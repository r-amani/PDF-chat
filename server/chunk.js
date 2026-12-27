const mongoose = require("mongoose");

const chunkSchema = new mongoose.Schema({
  docName: String,
  text: String,
  embedding: [Number],
});

module.exports = mongoose.model("Chunk", chunkSchema);