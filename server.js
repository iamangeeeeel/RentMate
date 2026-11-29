const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const publicDirectory = path.join(__dirname, "RentMate");
const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8"
};

const server = http.createServer((request, response) => {
    let pathname;
    try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch (error) {
        response.writeHead(400);
        response.end("Bad request");
        return;
    }

    const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
    const filePath = path.resolve(publicDirectory, relativePath);
    if (!filePath.startsWith(publicDirectory + path.sep)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
    }

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === "ENOENT" || error.code === "EISDIR") {
                response.writeHead(404);
                response.end("Not found");
                return;
            }

            console.error(`Unable to serve ${filePath}:`, error);
            response.writeHead(500);
            response.end("Internal server error");
            return;
        }

        const contentType = contentTypes[path.extname(filePath)] || "application/octet-stream";
        response.writeHead(200, { "Content-Type": contentType });
        response.end(content);
    });
});

const port = Number(process.env.PORT) || 5173;
server.listen(port, "0.0.0.0", () => {
    console.log(`RentMate is running at http://localhost:${port}`);
});