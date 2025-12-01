import * as admin from "firebase-admin";
import type { DocumentData, DocumentSnapshot } from "firebase-admin/firestore";
import * as functions from "firebase-functions";
import {
  Configuration,
  CountryCode,
  PlaidApi,
  PlaidEnvironments,
  Products,
  AccountsGetRequest,
  type AccountsGetResponse,
  TransactionsSyncRequest,
  type TransactionsSyncResponse,
  type AccountBase,
  type Transaction,
} from "plaid";

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

const config = new Configuration({
  basePath: PlaidEnvironments[(functions.config().plaid?.env as keyof typeof PlaidEnvironments) || "sandbox"],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": functions.config().plaid?.client_id,
      "PLAID-SECRET": functions.config().plaid?.secret,
    },
  },
});

const plaidClient = new PlaidApi(config);

interface ExchangePayload {
  publicToken: string;
  institutionId?: string;
  institutionName?: string;
}

async function fetchAccounts(accessToken: string, userId: string, itemMetadata?: { itemId?: string; institutionId?: string }) {
  const request: AccountsGetRequest = {
    access_token: accessToken,
  };
  const response = await plaidClient.accountsGet(request);
  const resolvedItemId = response.data.item?.item_id ?? itemMetadata?.itemId ?? null;
  const resolvedInstitutionId = response.data.item?.institution_id ?? itemMetadata?.institutionId ?? null;
  const batch = db.batch();
  response.data.accounts.forEach((account: AccountBase) => {
    const docRef = db.collection("accounts").doc(account.account_id);
    batch.set(docRef, {
      id: account.account_id,
      userId,
      name: account.name,
      type: account.type,
      provider: "Plaid",
      balance: account.balances.current ?? account.balances.available ?? 0,
      lastSynced: admin.firestore.FieldValue.serverTimestamp(),
      mask: account.mask,
      officialName: account.official_name,
      institutionId: resolvedInstitutionId,
      itemId: resolvedItemId,
    }, { merge: true });
  });
  await batch.commit();
}

export const createLinkToken = functions.https.onCall(async (_: unknown, context: functions.https.CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to continue.");
  }

  const response = await plaidClient.linkTokenCreate({
    user: { client_user_id: context.auth.uid },
    client_name: "BrightPocket",
    products: [Products.Transactions],
    country_codes: [CountryCode.Us],
    language: "en",
    webhook: functions.config().plaid?.webhook_url,
  });

  return response.data;
});

export const exchangePublicToken = functions.https.onCall(async (data: ExchangePayload, context: functions.https.CallableContext) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Sign in to continue.");
  }

  if (!data?.publicToken) {
    throw new functions.https.HttpsError("invalid-argument", "Missing public_token");
  }

  const exchangeResponse = await plaidClient.itemPublicTokenExchange({
    public_token: data.publicToken,
  });

  const accessToken = exchangeResponse.data.access_token;
  const itemId = exchangeResponse.data.item_id;

  await db.collection("plaidItems").doc(itemId).set({
    id: itemId,
    userId: context.auth.uid,
    accessToken,
    institution: {
      id: data.institutionId,
      name: data.institutionName,
    },
    cursor: admin.firestore.FieldValue.delete(),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });

  await fetchAccounts(accessToken, context.auth.uid, { itemId, institutionId: data.institutionId });

  return { itemId };
});

async function upsertTransactions(accessToken: string, itemId: string, userId: string, cursor?: string) {
  const request: TransactionsSyncRequest = {
    access_token: accessToken,
    cursor,
    count: 100,
  };

  let hasMore = true;
  let nextCursor = cursor;

  while (hasMore) {
    const response = await plaidClient.transactionsSync(request);
    nextCursor = response.data.next_cursor;
    hasMore = response.data.has_more;

    const batch = db.batch();
  response.data.added.forEach((transaction: Transaction) => {
      const docRef = db.collection("transactions").doc(transaction.transaction_id);
      batch.set(docRef, {
        id: transaction.transaction_id,
        userId,
        accountId: transaction.account_id,
        amount: -transaction.amount,
        date: transaction.date,
        merchant: transaction.name,
        category: transaction.category?.[0] ?? transaction.personal_finance_category?.primary,
        rawCategory: transaction.category,
        plaidItemId: itemId,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

  response.data.modified.forEach((transaction: Transaction) => {
      const docRef = db.collection("transactions").doc(transaction.transaction_id);
      batch.set(docRef, {
        amount: -transaction.amount,
        category: transaction.category?.[0] ?? transaction.personal_finance_category?.primary,
        date: transaction.date,
        merchant: transaction.name,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
    });

  response.data.removed.forEach((transaction: { transaction_id: string }) => {
      const docRef = db.collection("transactions").doc(transaction.transaction_id);
      batch.delete(docRef);
    });

    await batch.commit();
    request.cursor = nextCursor;
  }

  return nextCursor;
}

export const syncTransactions = functions.pubsub.schedule("every 1 hours").onRun(async () => {
  const snapshot = await db.collection("plaidItems").get();
  await Promise.all(snapshot.docs.map(async (docSnap: DocumentSnapshot<DocumentData>) => {
    const data = docSnap.data() as { accessToken?: string; userId?: string; cursor?: string } | undefined;
    if (!data?.accessToken || !data?.userId) {
      return;
    }
    const nextCursor = await upsertTransactions(data.accessToken, docSnap.id, data.userId, data.cursor);
    await docSnap.ref.update({ cursor: nextCursor, lastSyncedAt: admin.firestore.FieldValue.serverTimestamp() });
  }));
});

export const plaidWebhook = functions.https.onRequest(async (req: functions.Request, res: functions.Response) => {
  const { webhook_type, item_id } = req.body;
  if (webhook_type === "TRANSACTIONS" && item_id) {
    const item = await db.collection("plaidItems").doc(item_id).get();
    const data = item.data() as { accessToken?: string; userId?: string; cursor?: string } | undefined;
    if (data?.accessToken && data?.userId) {
      await upsertTransactions(data.accessToken, item_id, data.userId, data.cursor);
    }
  }
  res.status(200).send({ received: true });
});
