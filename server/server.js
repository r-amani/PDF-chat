require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const multer = require("multer");
const pdf = require("pdf-parse");
const { GoogleGenAI } = require("@google/genai");
const Chunk = require("./chunk");

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("MongoDB Connected..."))
  .catch((err) => console.log(err.message));

function chunkText(text, size = 800, overlap = 100) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    chunks.push(text.slice(start, start + size).trim());
    start += size - overlap;
  }
  return chunks.filter((c) => c.length > 0);
}

async function embedTexts(texts) {
  const res = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: texts,
    config: { outputDimensionality: 768 },
  });
  return res.embeddings.map((e) => e.values);
}

app.get("/", (req, res) => res.send("Server is running..."));

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const data = await pdf(req.file.buffer);
    const chunks = chunkText(data.text);
    const vectors = await embedTexts(chunks);
    const docs = chunks.map((text, i) => ({
      docName: req.file.originalname,
      text,
      embedding: vectors[i],
    }));

    // Replace old chunks of this file only
    await Chunk.deleteMany({ docName: req.file.originalname });
    const saved = await Chunk.insertMany(docs);
    const last = saved[saved.length - 1];

    // Check once a second, up to 20 times, until the last chunk is searchable
    for (let i = 0; i < 20; i++) {
      const hits = await Chunk.aggregate([
        {
          $vectorSearch: {
            index: "default",
            path: "embedding",
            queryVector: vectors[vectors.length - 1],
            filter: { docName: req.file.originalname },
            numCandidates: 50,
            limit: 4,
          },
        },
        { $project: { _id: 1 } },
      ]);

      if (hits.some((h) => h._id.equals(last._id))) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    res.json({
      pages: data.numpages,
      characters: data.text.length,
      chunks: chunks.length,
      dimensions: vectors[0].length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/ask", async (req, res) => {
  try {
    const { question, docName } = req.body;
    const [qVector] = await embedTexts([question]);

    const results = await Chunk.aggregate([
      {
        $vectorSearch: {
          index: "default",
          path: "embedding",
          queryVector: qVector,
          filter: { docName },
          numCandidates: 50,
          limit: 4,
        },
      },
      { $project: { text: 1, docName: 1, _id: 0 } },
    ]);

    const context = results.map((r) => r.text).join("\n---\n");
    const prompt = `Answer using only the context below. If the answer isn't there, say you don't know.\n\nContext:\n${context}\n\nQuestion: ${question}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: prompt,
      config: {
        maxOutputTokens: 2048,
        temperature: 0.2,
      },
    });

    res.json({ answer: response.text });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 5000, () =>
  console.log("Server on port " + (process.env.PORT || 5000)),
);