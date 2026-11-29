const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const mysql = require("mysql2/promise");

const publicDirectory = path.resolve(__dirname, "..", "public");
const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8"
};
const databaseConfig = {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "rentmate"
};

if (!/^[a-zA-Z0-9_]+$/.test(databaseConfig.database)) {
    throw new Error("DB_NAME may contain only letters, numbers, and underscores.");
}

let pool;

function sendJson(response, status, data) {
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(data));
}

function fail(status, message) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

async function readJson(request) {
    let raw = "";
    for await (const chunk of request) {
        raw += chunk;
        if (raw.length > 1024 * 1024) fail(413, "Request body is too large.");
    }

    try {
        return raw ? JSON.parse(raw) : {};
    } catch {
        fail(400, "Invalid JSON request body.");
    }
}

function requiredText(value, label, maxLength) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
        fail(400, `${label} is required and must be at most ${maxLength} characters.`);
    }
    return value.trim();
}

function passwordHash(password) {
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, 64);
    return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function verifyPassword(password, storedHash) {
    const [saltHex, hashHex] = storedHash.split(":");
    const expected = Buffer.from(hashHex, "hex");
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function currentUser(request) {
    const authorization = request.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) fail(401, "Please log in to continue.");

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await pool.execute(
        `SELECT u.id, u.name, u.email, u.role
         FROM auth_sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > CURRENT_TIMESTAMP`,
        [tokenHash]
    );
    if (!rows.length) fail(401, "Your session has expired. Please log in again.");
    return rows[0];
}

function requireRole(user, role) {
    if (user.role !== role) fail(403, "You do not have permission to perform this action.");
}

async function handleApi(request, response, url) {
    const pathname = url.pathname;
    const method = request.method;

    if (method === "GET" && pathname === "/api/rooms") {
        const [rooms] = await pool.execute(
            `SELECT id, name, location, price, type, contact, description
             FROM rooms ORDER BY created_at DESC`
        );
        return sendJson(response, 200, rooms);
    }

    if (method === "POST" && pathname === "/api/register") {
        const body = await readJson(request);
        const name = requiredText(body.name, "Name", 100);
        const email = requiredText(body.email, "Email", 254).toLowerCase();
        const password = requiredText(body.password, "Password", 200);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Enter a valid email address.");
        if (password.length < 8) fail(400, "Password must be at least 8 characters.");

        const [result] = await pool.execute(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'student')",
            [name, email, passwordHash(password)]
        );
        return sendJson(response, 201, { id: result.insertId, name, email, role: "student" });
    }

    if (method === "POST" && pathname === "/api/login") {
        const body = await readJson(request);
        const email = requiredText(body.email, "Email", 254).toLowerCase();
        const password = requiredText(body.password, "Password", 200);
        const [users] = await pool.execute(
            "SELECT id, name, email, password_hash, role FROM users WHERE email = ?",
            [email]
        );
        if (!users.length || !verifyPassword(password, users[0].password_hash)) {
            fail(401, "Incorrect email or password.");
        }

        const token = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        await pool.execute(
            "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 7 DAY))",
            [tokenHash, users[0].id]
        );
        const { id, name, role } = users[0];
        return sendJson(response, 200, { token, user: { id, name, email, role } });
    }

    if (method === "GET" && pathname === "/api/me") {
        return sendJson(response, 200, await currentUser(request));
    }

    if (method === "GET" && pathname === "/api/admin/users") {
        const user = await currentUser(request);
        requireRole(user, "admin");
        const [students] = await pool.execute(
            "SELECT id, name, email FROM users WHERE role = 'student' ORDER BY created_at DESC"
        );
        return sendJson(response, 200, students);
    }

    if (method === "POST" && pathname === "/api/logout") {
        const authorization = request.headers.authorization || "";
        const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
        if (token) {
            const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
            await pool.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [tokenHash]);
        }
        return sendJson(response, 200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/rooms") {
        const user = await currentUser(request);
        requireRole(user, "admin");
        const body = await readJson(request);
        const name = requiredText(body.name, "Boarding house name", 60);
        const location = requiredText(body.location, "Location", 160);
        const price = Number(body.price);
        if (!Number.isFinite(price) || price <= 0) fail(400, "Rent must be a positive number.");
        const type = requiredText(body.type, "Room type", 30);
        const contact = requiredText(body.contact, "Contact number", 40);
        const description = typeof body.description === "string" ? body.description.trim().slice(0, 240) : "";
        const [result] = await pool.execute(
            `INSERT INTO rooms (name, location, price, type, contact, description, owner_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [name, location, price, type, contact, description, user.id]
        );
        return sendJson(response, 201, {
            id: result.insertId, name, location, price, type, contact, description
        });
    }

    if (method === "GET" && pathname === "/api/bookings") {
        const user = await currentUser(request);
        const [bookings] = user.role === "admin"
            ? await pool.execute(
                `SELECT b.id, b.room_id AS roomId, r.name AS room, u.name, u.email,
                        b.amount, b.status, b.payment_status AS payment
                 FROM bookings b JOIN rooms r ON r.id = b.room_id
                 JOIN users u ON u.id = b.user_id ORDER BY b.created_at DESC`
            )
            : await pool.execute(
                `SELECT b.id, b.room_id AS roomId, r.name AS room, u.name, u.email,
                        b.amount, b.status, b.payment_status AS payment
                 FROM bookings b JOIN rooms r ON r.id = b.room_id
                 JOIN users u ON u.id = b.user_id
                 WHERE b.user_id = ? ORDER BY b.created_at DESC`,
                [user.id]
            );
        return sendJson(response, 200, bookings);
    }

    if (method === "POST" && pathname === "/api/bookings") {
        const user = await currentUser(request);
        requireRole(user, "student");
        const body = await readJson(request);
        const roomId = Number(body.roomId);
        if (!Number.isSafeInteger(roomId) || roomId <= 0) fail(400, "Select a valid room.");
        const [rooms] = await pool.execute("SELECT id, price FROM rooms WHERE id = ?", [roomId]);
        if (!rooms.length) fail(404, "This room is no longer available.");
        const [existing] = await pool.execute(
            "SELECT id FROM bookings WHERE user_id = ? AND room_id = ? AND status <> 'Rejected' LIMIT 1",
            [user.id, roomId]
        );
        if (existing.length) fail(409, "You already have a booking for this room.");
        const [result] = await pool.execute(
            "INSERT INTO bookings (user_id, room_id, amount) VALUES (?, ?, ?)",
            [user.id, roomId, rooms[0].price]
        );
        return sendJson(response, 201, { id: result.insertId });
    }

    const bookingStatus = pathname.match(/^\/api\/bookings\/(\d+)$/);
    if (method === "PATCH" && bookingStatus) {
        const user = await currentUser(request);
        requireRole(user, "admin");
        const body = await readJson(request);
        if (!["Approved", "Rejected"].includes(body.status)) fail(400, "Invalid booking status.");
        const [result] = await pool.execute(
            "UPDATE bookings SET status = ? WHERE id = ?",
            [body.status, Number(bookingStatus[1])]
        );
        if (!result.affectedRows) fail(404, "Booking not found.");
        return sendJson(response, 200, { ok: true });
    }

    if (method === "GET" && pathname === "/api/payments") {
        const user = await currentUser(request);
        const [payments] = user.role === "admin"
            ? await pool.execute(
                `SELECT p.id, p.booking_id AS bookingId, u.name, p.amount,
                        p.method, p.reference, p.status
                 FROM payments p JOIN users u ON u.id = p.user_id
                 ORDER BY p.created_at DESC`
            )
            : await pool.execute(
                `SELECT p.id, p.booking_id AS bookingId, u.name, p.amount,
                        p.method, p.reference, p.status
                 FROM payments p JOIN users u ON u.id = p.user_id
                 WHERE p.user_id = ? ORDER BY p.created_at DESC`,
                [user.id]
            );
        return sendJson(response, 200, payments);
    }

    if (method === "POST" && pathname === "/api/payments") {
        const user = await currentUser(request);
        requireRole(user, "student");
        const body = await readJson(request);
        const bookingId = Number(body.bookingId);
        const amount = Number(body.amount);
        const methodName = requiredText(body.method, "Payment method", 40);
        const reference = requiredText(body.reference, "Reference number", 100);
        const [bookings] = await pool.execute(
            "SELECT id, amount FROM bookings WHERE id = ? AND user_id = ?",
            [bookingId, user.id]
        );
        if (!bookings.length || !Number.isFinite(amount) || amount !== Number(bookings[0].amount)) {
            fail(400, "Invalid booking or payment amount.");
        }
        const [result] = await pool.execute(
            `INSERT INTO payments (booking_id, user_id, amount, method, reference)
             VALUES (?, ?, ?, ?, ?)`,
            [bookingId, user.id, amount, methodName, reference]
        );
        await pool.execute(
            "UPDATE bookings SET payment_status = 'Pending Verification' WHERE id = ?",
            [bookingId]
        );
        return sendJson(response, 201, { id: result.insertId });
    }

    const paymentVerification = pathname.match(/^\/api\/payments\/(\d+)\/verify$/);
    if (method === "PATCH" && paymentVerification) {
        const user = await currentUser(request);
        requireRole(user, "admin");
        const [result] = await pool.execute(
            "UPDATE payments SET status = 'Verified' WHERE id = ?",
            [Number(paymentVerification[1])]
        );
        if (!result.affectedRows) fail(404, "Payment not found.");
        await pool.execute(
            `UPDATE bookings b JOIN payments p ON p.booking_id = b.id
             SET b.payment_status = 'Verified' WHERE p.id = ?`,
            [Number(paymentVerification[1])]
        );
        return sendJson(response, 200, { ok: true });
    }

    sendJson(response, 404, { error: "API endpoint not found." });
}

async function initializeDatabase() {
    const bootstrapConnection = await mysql.createConnection({
        host: databaseConfig.host,
        port: databaseConfig.port,
        user: process.env.DB_BOOTSTRAP_USER || databaseConfig.user,
        password: process.env.DB_BOOTSTRAP_PASSWORD ?? databaseConfig.password
    });
    await bootstrapConnection.query(`CREATE DATABASE IF NOT EXISTS \`${databaseConfig.database}\``);
    await bootstrapConnection.end();

    pool = mysql.createPool({
        ...databaseConfig,
        waitForConnections: true,
        connectionLimit: 10,
        decimalNumbers: true
    });

    const schema = fs.readFileSync(path.resolve(__dirname, "..", "database", "schema.sql"), "utf8");
    for (const statement of schema.split(";").map(item => item.trim()).filter(Boolean)) {
        await pool.query(statement);
    }

    const [passwordHashColumns] = await pool.execute(
        `SELECT CHARACTER_MAXIMUM_LENGTH AS length
         FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'password_hash'`
    );
    if (Number(passwordHashColumns[0].length) < 200) {
        await pool.query("ALTER TABLE users MODIFY password_hash VARCHAR(200) NOT NULL");
    }

    await pool.execute(
        `DELETE FROM rooms
         WHERE owner_id IS NULL AND (
             (name = ? AND location = ? AND price = ? AND type = ? AND contact = ? AND description = ?) OR
             (name = ? AND location = ? AND price = ? AND type = ? AND contact = ? AND description = ?)
         )`,
        [
            "Affordable Boarding House", "Mamburao", 1500, "Shared",
            "09123456789", "Affordable room for students.",
            "Private Room", "Mamburao", 2500, "Solo",
            "09987654321", "Clean and comfortable room."
        ]
    );

    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminEmail && adminPassword) {
        const [admins] = await pool.execute("SELECT id FROM users WHERE email = ?", [adminEmail.toLowerCase()]);
        if (!admins.length) {
            await pool.execute(
                "INSERT INTO users (name, email, password_hash, role) VALUES ('Administrator', ?, ?, 'admin')",
                [adminEmail.toLowerCase(), passwordHash(adminPassword)]
            );
            console.log("Created the configured RentMate administrator account.");
        }
    } else if (adminEmail || adminPassword) {
        throw new Error("Set both ADMIN_EMAIL and ADMIN_PASSWORD to configure the administrator.");
    } else {
        console.warn("ADMIN_EMAIL and ADMIN_PASSWORD are unset; no administrator account was created.");
    }
}

const server = http.createServer(async (request, response) => {
    let url;
    try {
        url = new URL(request.url, "http://localhost");
        if (url.pathname.startsWith("/api/")) {
            await handleApi(request, response, url);
            return;
        }
    } catch (error) {
        const status = error.status || (error.code === "ER_DUP_ENTRY" ? 409 : 500);
        if (status === 500) console.error("API request failed:", error);
        sendJson(response, status, {
            error: status === 500 ? "The request could not be completed." :
                error.code === "ER_DUP_ENTRY" ? "An account with this email already exists." : error.message
        });
        return;
    }

    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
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

const port = Number(process.env.PORT) || 5181;
initializeDatabase().then(() => {
    server.listen(port, "0.0.0.0", () => {
        console.log(`RentMate is running at http://localhost:${port}`);
    });
}).catch(error => {
    console.error("Unable to initialize the RentMate database:", error);
    process.exitCode = 1;
});
