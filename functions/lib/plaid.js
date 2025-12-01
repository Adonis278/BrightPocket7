"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.plaidWebhook = exports.syncTransactions = exports.exchangePublicToken = exports.createLinkToken = void 0;
const admin = __importStar(require("firebase-admin"));
const functions = __importStar(require("firebase-functions"));
const plaid_1 = require("plaid");
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.firestore();
const config = new plaid_1.Configuration({
    basePath: plaid_1.PlaidEnvironments[functions.config().plaid?.env || "sandbox"],
    baseOptions: {
        headers: {
            "PLAID-CLIENT-ID": functions.config().plaid?.client_id,
            "PLAID-SECRET": functions.config().plaid?.secret,
        },
    },
});
const plaidClient = new plaid_1.PlaidApi(config);
async function fetchAccounts(accessToken, userId, itemMetadata) {
    const request = {
        access_token: accessToken,
    };
    const response = await plaidClient.accountsGet(request);
    const resolvedItemId = response.data.item?.item_id ?? itemMetadata?.itemId ?? null;
    const resolvedInstitutionId = response.data.item?.institution_id ?? itemMetadata?.institutionId ?? null;
    const batch = db.batch();
    response.data.accounts.forEach((account) => {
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
exports.createLinkToken = functions.https.onCall(async (_, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError("unauthenticated", "Sign in to continue.");
    }
    const response = await plaidClient.linkTokenCreate({
        user: { client_user_id: context.auth.uid },
        client_name: "ClearPath Finance",
        products: [plaid_1.Products.Transactions],
        country_codes: [plaid_1.CountryCode.Us],
        language: "en",
        webhook: functions.config().plaid?.webhook_url,
    });
    return response.data;
});
exports.exchangePublicToken = functions.https.onCall(async (data, context) => {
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
async function upsertTransactions(accessToken, itemId, userId, cursor) {
    const request = {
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
        response.data.added.forEach((transaction) => {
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
        response.data.modified.forEach((transaction) => {
            const docRef = db.collection("transactions").doc(transaction.transaction_id);
            batch.set(docRef, {
                amount: -transaction.amount,
                category: transaction.category?.[0] ?? transaction.personal_finance_category?.primary,
                date: transaction.date,
                merchant: transaction.name,
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            }, { merge: true });
        });
        response.data.removed.forEach((transaction) => {
            const docRef = db.collection("transactions").doc(transaction.transaction_id);
            batch.delete(docRef);
        });
        await batch.commit();
        request.cursor = nextCursor;
    }
    return nextCursor;
}
exports.syncTransactions = functions.pubsub.schedule("every 1 hours").onRun(async () => {
    const snapshot = await db.collection("plaidItems").get();
    await Promise.all(snapshot.docs.map(async (docSnap) => {
        const data = docSnap.data();
        if (!data?.accessToken || !data?.userId) {
            return;
        }
        const nextCursor = await upsertTransactions(data.accessToken, docSnap.id, data.userId, data.cursor);
        await docSnap.ref.update({ cursor: nextCursor, lastSyncedAt: admin.firestore.FieldValue.serverTimestamp() });
    }));
});
exports.plaidWebhook = functions.https.onRequest(async (req, res) => {
    const { webhook_type, item_id } = req.body;
    if (webhook_type === "TRANSACTIONS" && item_id) {
        const item = await db.collection("plaidItems").doc(item_id).get();
        const data = item.data();
        if (data?.accessToken && data?.userId) {
            await upsertTransactions(data.accessToken, item_id, data.userId, data.cursor);
        }
    }
    res.status(200).send({ received: true });
});
