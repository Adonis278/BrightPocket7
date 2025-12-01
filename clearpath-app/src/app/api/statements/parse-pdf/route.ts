import { NextRequest, NextResponse } from "next/server";

type ParsedRow = {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  category?: string;
};

const categoryKeywords: Record<string, string[]> = {
  groceries: ["grocery", "supermarket", "whole foods", "trader joe", "kroger", "aldi", "safeway"],
  dining: ["cafe", "restaurant", "coffee", "starbucks", "chipotle", "grill", "pizza", "mcdonald"],
  transport: ["uber", "lyft", "shell", "chevron", "exxon", "gas", "bp", "mobil"],
  housing: ["rent", "mortgage", "landlord", "property"],
  utilities: ["utility", "power", "electric", "water", "comcast", "verizon", "at&t"],
  income: ["payroll", "salary", "deposit", "payment", "paycheck", "direct dep"],
  healthcare: ["pharmacy", "cvs", "walgreens", "medical", "doctor", "clinic"],
  shopping: ["amazon", "walmart", "target", "ebay", "best buy"],
};

const detectCategory = (merchant: string, fallback?: string) => {
  const lower = merchant.toLowerCase();
  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    if (keywords.some((keyword) => lower.includes(keyword))) {
      return category;
    }
  }
  return fallback ?? "general";
};

const normalizeAmount = (value: string): number => {
  const cleaned = value.replace(/[^0-9.-]+/g, "");
  return Number(cleaned) || 0;
};

const extractTransactions = (text: string): ParsedRow[] => {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const transactions: ParsedRow[] = [];

  // Pattern 1: MM/DD/YYYY or MM-DD-YYYY followed by description and amounts
  // Pattern 2: YYYY-MM-DD formats
  const datePatterns = [
    /(\d{1,2}\/\d{1,2}\/\d{2,4})/,
    /(\d{1,2}-\d{1,2}-\d{2,4})/,
    /(\d{4}-\d{1,2}-\d{1,2})/,
  ];

  // Currency pattern: optional - or +, followed by optional $, then digits with optional comma/decimal
  const amountPattern = /[-+]?\$?\s*\d{1,3}(?:,\d{3})*(?:\.\d{2})?/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip header-like lines
    if (
      line.toLowerCase().includes("date") ||
      line.toLowerCase().includes("description") ||
      line.toLowerCase().includes("balance") ||
      line.toLowerCase().includes("statement") ||
      line.length < 10
    ) {
      continue;
    }

    let dateMatch: RegExpMatchArray | null = null;
    for (const pattern of datePatterns) {
      dateMatch = line.match(pattern);
      if (dateMatch) break;
    }

    if (!dateMatch) continue;

    const dateStr = dateMatch[1];
    const restOfLine = line.substring((dateMatch.index ?? 0) + dateStr.length).trim();

    // Extract all amounts from the rest of the line
    const amounts = Array.from(restOfLine.matchAll(amountPattern)).map((m) => normalizeAmount(m[0]));

    if (amounts.length === 0) continue;

    // Take the last amount as the transaction amount (common in bank statements)
    const amount = amounts[amounts.length - 1];

    // Everything before the last amount is likely the merchant
    const amountIndex = restOfLine.lastIndexOf(amounts[amounts.length - 1].toString());
    let merchant = restOfLine.substring(0, amountIndex).trim();

    // Remove any remaining amounts from merchant name
    merchant = merchant.replace(amountPattern, "").trim();

    // Clean up merchant name
    merchant = merchant.replace(/\s{2,}/g, " ").trim();

    if (!merchant || merchant.length < 3) {
      merchant = `Transaction ${i}`;
    }

    // Normalize date to ISO format
    let isoDate: string;
    try {
      const parsed = new Date(dateStr);
      if (isNaN(parsed.getTime())) {
        isoDate = new Date().toISOString().split("T")[0];
      } else {
        isoDate = parsed.toISOString().split("T")[0];
      }
    } catch {
      isoDate = new Date().toISOString().split("T")[0];
    }

    transactions.push({
      id: crypto.randomUUID(),
      date: isoDate,
      merchant,
      amount,
      category: detectCategory(merchant),
    });
  }

  return transactions;
};

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!file.type.includes("pdf")) {
      return NextResponse.json({ error: "Only PDF files are supported" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let pdfParse: (data: Buffer | ArrayBuffer | Uint8Array | string) => Promise<{ text: string }>;
    try {
      const module = await import("pdf-parse");
      pdfParse = module.default;
    } catch (importError) {
      console.error("Failed to import pdf-parse:", importError);
      return NextResponse.json(
        { error: "PDF parsing library is not available. Please contact support." },
        { status: 500 },
      );
    }

    let text = "";
    try {
      const { text: extractedText } = await pdfParse(buffer);
      text = extractedText ?? "";
    } catch (parseError) {
      console.error("Failed to parse PDF:", parseError);
      return NextResponse.json(
        { error: "Could not parse the PDF file. Please ensure it's a valid PDF." },
        { status: 400 },
      );
    }

    if (!text || text.trim().length === 0) {
      return NextResponse.json({ error: "Could not extract text from PDF" }, { status: 400 });
    }

    const transactions = extractTransactions(text);

    if (transactions.length === 0) {
      return NextResponse.json(
        { error: "No transactions found. Please ensure the PDF contains a transaction table." },
        { status: 400 },
      );
    }

    return NextResponse.json({ transactions, originalText: text.substring(0, 500) }, { status: 200 });
  } catch (error) {
    console.error("PDF parsing error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to parse PDF statement: ${errorMessage}` },
      { status: 500 },
    );
  }
}
