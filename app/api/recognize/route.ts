export const runtime = "nodejs";

const MODEL = process.env.OPENAI_MODEL || "gpt-5.2";
const MAX_IMAGES = 8;

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    store_name: { type: "string" },
    menu_date: { type: "string" },
    duplicates_removed: { type: "boolean" },
    warnings: {
      type: "array",
      items: { type: "string" },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          style: { type: "string" },
          brewery: { type: "string" },
          region: { type: "string" },
          price: { type: "string" },
          size: { type: "string" },
          serving: { type: "string" },
          notes: { type: "string" },
          confidence: { type: "number" },
        },
        required: [
          "name",
          "style",
          "brewery",
          "region",
          "price",
          "size",
          "serving",
          "notes",
          "confidence",
        ],
      },
    },
  },
  required: ["store_name", "menu_date", "duplicates_removed", "warnings", "items"],
};

function extractOutputText(payload: any): string {
  if (typeof payload?.output_text === "string") {
    return payload.output_text;
  }
  if (!Array.isArray(payload?.output)) return "";
  for (const item of payload.output) {
    if (!Array.isArray(item?.content)) continue;
    for (const content of item.content) {
      if (content?.type === "output_text" && typeof content?.text === "string") {
        return content.text;
      }
    }
  }
  return "";
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Missing OPENAI_API_KEY" }, { status: 500 });
  }

  const formData = await request.formData();
  const files = formData
    .getAll("images")
    .filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return Response.json({ error: "No images provided" }, { status: 400 });
  }

  if (files.length > MAX_IMAGES) {
    return Response.json(
      { error: `Too many images. Max is ${MAX_IMAGES}.` },
      { status: 400 },
    );
  }

  const images = await Promise.all(
    files.map(async (file) => {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      const mime = file.type || "image/jpeg";
      return `data:${mime};base64,${base64}`;
    }),
  );

  const systemPrompt =
    "あなたは居酒屋メニュー表の写真から日本酒だけを抽出するアシスタントです。" +
    "複数枚の写真を統合して読み取り、重複は1件にまとめます。" +
    "ただし同じ銘柄でも特定名称(純米/純米吟醸/純米大吟醸/大吟醸/吟醸/本醸造/特別純米/特別本醸造/生酛/山廃/生酒/にごり/スパークリングなど)が違う場合は別商品として残してください。" +
    "価格・容量・提供形態(グラス/一合/ボトルなど)が違う場合も別商品です。" +
    "読めない項目は空文字にし、数値は見えたまま簡潔に書いてください。" +
    "必ずJSONスキーマに厳密に従ってください。";

  const userText =
    "以下のメニュー画像から日本酒の一覧を抽出してください。" +
    "日本酒以外(ビール、焼酎、ワイン等)は除外してください。" +
    "銘柄・特定名称・容量・価格・提供形態が分かれば出してください。";

  const input = [
    {
      role: "user",
      content: [
        { type: "input_text", text: userText },
        ...images.map((imageUrl) => ({ type: "input_image", image_url: imageUrl })),
      ],
    },
  ];

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      instructions: systemPrompt,
      input,
      max_output_tokens: 1200,
      text: {
        format: {
          type: "json_schema",
          name: "sake_menu",
          strict: true,
          schema,
        },
      },
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    let message = "OpenAI API error";
    try {
      const parsed = JSON.parse(details);
      if (parsed?.error?.message) {
        message = `OpenAI API error: ${parsed.error.message}`;
      }
    } catch (error) {
      // keep default message
    }
    return Response.json(
      { error: message, details },
      { status: response.status },
    );
  }

  const payload = await response.json();
  const outputText = extractOutputText(payload);
  if (!outputText) {
    return Response.json(
      { error: "No output_text from OpenAI", details: payload },
      { status: 502 },
    );
  }

  try {
    const parsed = JSON.parse(outputText);
    return Response.json({ data: parsed });
  } catch (error) {
    return Response.json(
      {
        error: "Failed to parse JSON",
        details: outputText,
      },
      { status: 502 },
    );
  }
}
