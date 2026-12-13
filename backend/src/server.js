import mongoose from "mongoose";
import { createApp } from "./app.js";
import { initialize } from "./models.js";

import { mlClient } from "./routing.js";
const app = createApp({
  secret: process.env.JWT_SECRET,
  ...mlClient(process.env.ML_URL || "http://127.0.0.1:8000"),
});
await mongoose.connect(process.env.MONGODB_URI);
await initialize();
app.listen(process.env.PORT || 4000, "127.0.0.1", () =>
  console.log("TicketSense API ready"),
);
