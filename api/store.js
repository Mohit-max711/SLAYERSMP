const fs = require("fs");
const path = require("path");

module.exports = (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const file = path.join(process.cwd(), "data.json");
    const store = JSON.parse(fs.readFileSync(file, "utf8"));
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json(store);
  } catch (error) {
    console.error("Unable to load store data:", error);
    return res.status(500).json({ error: "Store data unavailable" });
  }
};
