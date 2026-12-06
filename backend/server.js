
import "dotenv/config";
import app from "./src/app.js";

const PORT = process.env.PORT || 5001;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long");
}

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
