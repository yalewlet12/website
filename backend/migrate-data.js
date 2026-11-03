require("dotenv").config();

const { DatabaseSync } = require("node:sqlite");
const supabase = require("./supabase");

function parseJSON(value, fallback = {}) {
    if (value === null || value === undefined || value === "") {
        return fallback;
    }
    if (typeof value === "object") return value;

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

async function migrate() {
    const db = new DatabaseSync("./data/portfolio.db");

    try {
        const portfolio = db.prepare(
            "SELECT * FROM portfolio WHERE id = 1"
        ).get();

        const projects = db.prepare(
            "SELECT * FROM projects ORDER BY id"
        ).all();

        const messages = db.prepare(
            "SELECT * FROM messages ORDER BY id"
        ).all();

        console.log("Local records loaded:");
        console.log("Portfolio:", portfolio ? 1 : 0);
        console.log("Projects:", projects.length);
        console.log("Messages:", messages.length);

        const remoteProjects = await supabase
            .from("projects")
            .select("id", { count: "exact", head: true });

        const remoteMessages = await supabase
            .from("messages")
            .select("id", { count: "exact", head: true });

        if (remoteProjects.error) throw remoteProjects.error;
        if (remoteMessages.error) throw remoteMessages.error;

        if (remoteProjects.count !== 0 || remoteMessages.count !== 0) {
            throw new Error(
                "Online projects or messages are no longer empty. Migration stopped."
            );
        }

        if (portfolio) {
            const { error } = await supabase
                .from("portfolio")
                .upsert({
                    id: 1,
                    draft_content: parseJSON(portfolio.draft_content),
                    pub_content: parseJSON(
                        portfolio.pub_content ?? portfolio.published_content
                    ),
                    updated_at: portfolio.updated_at
                });

            if (error) throw error;
        }

        if (projects.length) {
            const projectRows = projects.map(p => ({
                id: p.id,
                title: p.title,
                description: p.description || "",
                image: p.image || "",
                technologies: parseJSON(p.technologies, []),
                project_url: p.project_url || "",
                published: Boolean(p.published),
                position: p.position || 0,
                created_at: p.created_at
            }));

            const { error } = await supabase
                .from("projects")
                .upsert(projectRows, { onConflict: "id" });

            if (error) throw error;
        }

        if (messages.length) {
            const messageRows = messages.map(m => ({
                id: m.id,
                name: m.name,
                email: m.email,
                message: m.message,
                created_at: m.created_at
            }));

            const { error } = await supabase
                .from("messages")
                .upsert(messageRows, { onConflict: "id" });

            if (error) throw error;
        }

        console.log("Migration completed successfully!");
        console.log("Portfolio:", portfolio ? 1 : 0);
        console.log("Projects transferred:", projects.length);
        console.log("Messages transferred:", messages.length);
    } finally {
        db.close();
    }
}

migrate().catch(error => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
});