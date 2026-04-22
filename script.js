(async () => {
    const results = [];

    for (let i = xxxx; i <= xxxx; i++) {
        const url = `https://portal.olagshs.edu.gh/parent/home.php?page=10&std=${i}`;

        try {
            const res = await fetch(url, { credentials: "include" });
            const html = await res.text();

            // Parse HTML into a document
            const doc = new DOMParser().parseFromString(html, "text/html");

            // Find all spans and look for NAME label
            const spans = Array.from(doc.querySelectorAll("span"));

            let name = null;

            for (let j = 0; j < spans.length; j++) {
                if (spans[j].textContent.trim().toUpperCase().includes("NAME")) {
                    // The name is usually the next text node or sibling
                    let next = spans[j].nextSibling;

                    // Skip empty text nodes
                    while (next && (!next.textContent || !next.textContent.trim())) {
                        next = next.nextSibling;
                    }

                    if (next) {
                        name = next.textContent.trim();
                    }
                    break;
                }
            }

            if (name) {
                console.log(`${i}: ${name}`);
                results.push({ id: i, name });
            } else {
                console.log(`${i}: [NO NAME FOUND]`);
            }

        } catch (err) {
            console.error(`Error at ${i}`, err);
        }

        await new Promise(r => setTimeout(r, 100));
    }

    console.log("=== FINAL RESULTS ===");
    console.table(results);
})();
