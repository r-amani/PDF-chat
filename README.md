# PDF Chat

Upload a PDF and ask questions about it. Answers are generated only from the document's content.

## How it works
1. The server extracts the text and splits it into overlapping chunks.
2. Each chunk is embedded with Gemini and stored in MongoDB Atlas.
3. A question is embedded too, and vector search finds the closest chunks.
4. Gemini answers using those chunks.

## Run locally
1. Add `server/.env` with `GEMINI_API_KEY`, `MONGODB_URI` and `PORT=5000`.
2. In Atlas, create a Vector Search index named `default` on the `chunks` collection:
   - vector field `embedding`, 768 dimensions, cosine similarity
   - filter field `docName`
3. In `server`: `npm install`, then `node server.js`
4. In `client`: `npm install`, then `npm run dev`
