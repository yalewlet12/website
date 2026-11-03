require("dotenv").config();

const fs = require("fs");
const path = require("path");
const supabase = require("./supabase");

const BUCKET = "portfolio-uploads";
const UPLOAD_DIR = path.join(__dirname, "../frontend/uploads");

const mimeTypes = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif"
};

async function main() {
  const files = fs.readdirSync(UPLOAD_DIR)
    .filter(name => name !== ".gitkeep");

  const publicUrls = {};

  for (const filename of files) {
    const filePath = path.join(UPLOAD_DIR, filename);
    const extension = path.extname(filename).toLowerCase();
    const contentType = mimeTypes[extension];

    if (!contentType) {
      console.log("Skipping unsupported file:", filename);
      continue;
    }

    const buffer = fs.readFileSync(filePath);

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(filename, buffer, {
        contentType,
        upsert: true
      });

    if (error) throw error;

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(filename);

    publicUrls[filename] = data.publicUrl;

    console.log("Uploaded:", filename);
  }

  const { data: projects, error: projectError } = await supabase
    .from("projects")
    .select("id,image");

  if (projectError) throw projectError;

  for (const project of projects) {
    if (project.image) {
      const filename = path.basename(
        project.image.split("?")[0]
      );

      if (publicUrls[filename]) {
        const { error } = await supabase
          .from("projects")
          .update({ image: publicUrls[filename] })
          .eq("id", project.id);

        if (error) throw error;
      }
    }
  }

  console.log("\nImage migration completed!");
}

main().catch(error => {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
});