const $ = id => document.getElementById(id);
const API_BASE = "/api";

let rooms = [];
let users = [];
let bookings = [];
let payments = [];
let currentUser = null;
let selectedRoom = null;

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
    })[character]);
}

async function api(path, options = {}) {
    const headers = { "Content-Type": "application/json", ...options.headers };
    const token = localStorage.getItem("rentmateToken");
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    return result;
}

function money(value) {
    return "₱" + Number(value).toLocaleString("en-PH");
}

function setActiveView(view) {
    document.querySelectorAll("main > section[data-view]").forEach(section => {
        section.classList.toggle("view-hidden", section.dataset.view !== view);
    });

    document.querySelectorAll(".site-header nav [data-view-target]").forEach(link => {
        if (link.dataset.viewTarget === view) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
}

function viewFromHash() {
    switch (window.location.hash) {
        case "#owner":
            return "owners";
        case "#studentDashboard":
        case "#payment":
            return "student";
        case "#adminDashboard":
            return "admin";
        default:
            return "rooms";
    }
}

document.querySelectorAll("[data-view-target]").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        const view = link.dataset.viewTarget;
        const hash = link.getAttribute("href");
        if (window.location.hash !== hash) window.history.pushState(null, "", hash);
        setActiveView(view);
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
});

window.addEventListener("popstate", () => setActiveView(viewFromHash()));

function displayRooms(list = rooms) {
    $("roomGrid").innerHTML = "";
    $("resultCount").textContent = list.length + " boarding house(s) found";
    $("emptyState").classList.toggle("hidden", list.length > 0);

    list.forEach(room => {
        const card = document.createElement("div");
        card.className = "room-card";
        card.innerHTML = `
            <div class="room-art">🏠</div>
            <div class="room-info">
                <h3>${escapeHtml(room.name)}</h3>
                <p class="room-location">📍 ${escapeHtml(room.location)}</p>
                <span class="room-type">${escapeHtml(room.type)}</span>
                <p class="room-price">${money(room.price)} / month</p>
                <button class="details-button" type="button">View Details</button>
            </div>`;
        card.querySelector("button").onclick = () => showRoom(room.id);
        $("roomGrid").appendChild(card);
    });
}

function searchRooms() {
    const location = $("locationSearch").value.toLowerCase();
    const type = $("typeFilter").value.toLowerCase();
    displayRooms(rooms.filter(room =>
        (room.name.toLowerCase().includes(location) ||
            room.location.toLowerCase().includes(location)) &&
        (!type || type === "all" || room.type.toLowerCase() === type)
    ));
}

$("searchButton").onclick = searchRooms;
$("locationSearch").oninput = searchRooms;
$("typeFilter").onchange = searchRooms;

function showRoom(id) {
    selectedRoom = rooms.find(room => Number(room.id) === Number(id));
    if (!selectedRoom) return;

    $("modalTitle").textContent = selectedRoom.name;
    $("modalLocation").textContent = selectedRoom.location;
    $("modalPrice").textContent = money(selectedRoom.price) + " / month";
    $("modalType").textContent = selectedRoom.type;
    $("modalDescription").textContent = selectedRoom.description;
    $("modalContact").textContent = selectedRoom.contact;
    $("roomModal").classList.remove("hidden");
}

$("closeModal").onclick = () => $("roomModal").classList.add("hidden");

$("copyContact").onclick = async () => {
    try {
        await navigator.clipboard.writeText($("modalContact").textContent);
        $("copyMessage").textContent = "Contact copied!";
    } catch {
        $("copyMessage").textContent = "Please copy the number manually.";
    }
};

$("accountButton").onclick = () => {
    if (currentUser) {
        dashboard().catch(showRequestError);
        return;
    }
    $("accountModal").classList.remove("hidden");
    showLogin();
};

$("closeAccount").onclick = () => $("accountModal").classList.add("hidden");

function showLogin(registrationMessage = "") {
    $("accountContent").innerHTML = `
        <h2>Login</h2>
        <form id="loginForm">
            <label for="loginEmail">Email address</label>
            <input id="loginEmail" type="email" autocomplete="email" placeholder="Email" required>
            <label for="loginPassword">Password</label>
            <input id="loginPassword" type="password" autocomplete="current-password" placeholder="Password" required>
            <button class="primary-button" type="submit">Login</button>
        </form>
        <p id="loginMessage" class="form-message" aria-live="polite">${escapeHtml(registrationMessage)}</p>
        <p>Don't have an account? <a href="#" id="showRegister">Register here</a></p>`;

    $("loginForm").onsubmit = login;
    $("showRegister").onclick = event => {
        event.preventDefault();
        showRegister();
    };
}

function showRegister() {
    $("accountContent").innerHTML = `
        <h2>Student Registration</h2>
        <form id="registerForm">
            <label for="regName">Full name</label>
            <input id="regName" maxlength="100" autocomplete="name" required>
            <label for="regEmail">Email address</label>
            <input id="regEmail" type="email" maxlength="254" autocomplete="email" required>
            <label for="regPassword">Password (at least 8 characters)</label>
            <input id="regPassword" type="password" minlength="8" autocomplete="new-password" required>
            <button class="primary-button" type="submit">Register</button>
        </form>
        <p id="regMessage" class="form-message" aria-live="polite"></p>
        <a href="#" id="showLogin">Back to Login</a>`;

    $("registerForm").onsubmit = async event => {
        event.preventDefault();
        const message = $("regMessage");
        try {
            await api("/register", {
                method: "POST",
                body: {
                    name: $("regName").value,
                    email: $("regEmail").value,
                    password: $("regPassword").value
                }
            });
            showLogin("Registration successful. You can now log in.");
        } catch (error) {
            message.textContent = error.message;
        }
    };

    $("showLogin").onclick = event => {
        event.preventDefault();
        showLogin();
    };
}

async function login(event) {
    event.preventDefault();
    const message = $("loginMessage");
    try {
        const result = await api("/login", {
            method: "POST",
            body: { email: $("loginEmail").value, password: $("loginPassword").value }
        });
        localStorage.setItem("rentmateToken", result.token);
        currentUser = result.user;
        $("accountModal").classList.add("hidden");
        $("accountButton").textContent = "Dashboard";
        await dashboard();
    } catch (error) {
        message.textContent = error.message;
    }
}

async function refreshUserData() {
    const [loadedBookings, loadedPayments, loadedUsers] = await Promise.all([
        api("/bookings"),
        api("/payments"),
        currentUser.role === "admin" ? api("/admin/users") : Promise.resolve([])
    ]);
    bookings = loadedBookings;
    payments = loadedPayments;
    users = loadedUsers;
}

async function dashboard() {
    if (!currentUser) return;
    await refreshUserData();
    $("dashboardModal").classList.remove("hidden");

    if (currentUser.role === "student") {
        $("dashboardContent").innerHTML = `
            <h2>Student Dashboard</h2>
            <p>Welcome, ${escapeHtml(currentUser.name)}!</p>
            <h3>My Bookings</h3>
            ${bookings.map(booking => `
                <p>${escapeHtml(booking.room)} - ${escapeHtml(booking.status)}</p>
                <p>Payment: ${escapeHtml(booking.payment)}</p>
                ${booking.status !== "Rejected" && booking.payment === "Not Paid"
                    ? `<button class="primary-button" onclick="pay(${Number(booking.id)})">Pay Now</button>` : ""}
            `).join("") || "No bookings yet."}
            <button class="primary-button" onclick="logout()">Logout</button>`;
        return;
    }

    $("dashboardContent").innerHTML = `
        <h2>Admin Dashboard</h2>
        <p>Welcome, ${escapeHtml(currentUser.name)}!</p>
        <p>Students: ${users.length}</p>
        <p>Rooms: ${rooms.length}</p>
        <p>Bookings: ${bookings.length}</p>
        <h3>Bookings</h3>
        ${bookings.map(booking => `
            <p>${escapeHtml(booking.room)} - ${escapeHtml(booking.name)} - ${escapeHtml(booking.status)}</p>
            ${booking.status === "Pending" ? `
                <button class="primary-button" onclick="approve(${Number(booking.id)})">Approve</button>
                <button class="primary-button" onclick="reject(${Number(booking.id)})">Reject</button>` : ""}
        `).join("") || "No bookings yet."}
        <h3>Payments</h3>
        ${payments.map(payment => `
            <p>${escapeHtml(payment.name)} - ${money(payment.amount)} - ${escapeHtml(payment.status)}</p>
            ${payment.status !== "Verified"
                ? `<button class="primary-button" onclick="verify(${Number(payment.id)})">Verify Payment</button>` : ""}
        `).join("") || "No payments yet."}
        <button class="primary-button" onclick="logout()">Logout</button>`;
}

$("closeDashboard").onclick = () => $("dashboardModal").classList.add("hidden");

$("bookRoomButton").onclick = async () => {
    if (!currentUser || currentUser.role !== "student") {
        alert("Please login as a student first.");
        $("roomModal").classList.add("hidden");
        $("accountModal").classList.remove("hidden");
        showLogin();
        return;
    }
    if (!selectedRoom) return;

    try {
        await api("/bookings", { method: "POST", body: { roomId: selectedRoom.id } });
        $("roomModal").classList.add("hidden");
        alert("Booking submitted!");
        await dashboard();
    } catch (error) {
        alert(error.message);
    }
};

async function pay(id) {
    const booking = bookings.find(item => Number(item.id) === Number(id));
    if (!booking) return;

    $("dashboardModal").classList.add("hidden");
    setActiveView("student");
    $("payment").scrollIntoView({ behavior: "smooth" });
    $("paymentBooking").innerHTML =
        `<option value="${Number(booking.id)}">${escapeHtml(booking.room)}</option>`;
    $("paymentAmount").value = booking.amount;
}

$("paymentForm").onsubmit = async event => {
    event.preventDefault();
    if (!currentUser || currentUser.role !== "student") return;

    const message = $("paymentMessage");
    try {
        await api("/payments", {
            method: "POST",
            body: {
                bookingId: Number($("paymentBooking").value),
                amount: Number($("paymentAmount").value),
                method: $("paymentMethod").value,
                reference: $("paymentReference").value
            }
        });
        $("paymentForm").reset();
        message.textContent = "Payment submitted for verification!";
        await refreshUserData();
    } catch (error) {
        message.textContent = error.message;
    }
};

async function updateBooking(id, status) {
    try {
        await api(`/bookings/${Number(id)}`, { method: "PATCH", body: { status } });
        await dashboard();
    } catch (error) {
        showRequestError(error);
    }
}

function approve(id) {
    return updateBooking(id, "Approved");
}

function reject(id) {
    return updateBooking(id, "Rejected");
}

async function verify(id) {
    try {
        await api(`/payments/${Number(id)}/verify`, { method: "PATCH" });
        await dashboard();
    } catch (error) {
        showRequestError(error);
    }
}

$("listingForm").onsubmit = async event => {
    event.preventDefault();
    const message = $("formMessage");
    if (!currentUser || currentUser.role !== "admin") {
        message.textContent = "Admin login required to add listings.";
        return;
    }

    try {
        await api("/rooms", {
            method: "POST",
            body: {
                name: $("roomName").value,
                location: $("roomLocation").value,
                price: Number($("roomPrice").value),
                type: $("roomType").value,
                contact: $("roomContact").value,
                description: $("roomDescription").value
            }
        });
        rooms = await api("/rooms");
        displayRooms();
        $("listingForm").reset();
        message.textContent = "Room added successfully!";
    } catch (error) {
        message.textContent = error.message;
    }
};

async function logout() {
    let logoutError;
    try {
        await api("/logout", { method: "POST" });
    } catch (error) {
        logoutError = error;
    } finally {
        localStorage.removeItem("rentmateToken");
        currentUser = null;
        bookings = [];
        payments = [];
        users = [];
        $("dashboardModal").classList.add("hidden");
        $("accountButton").textContent = "Login";
    }
    if (logoutError) showRequestError(logoutError);
}

function showRequestError(error) {
    console.error(error);
    alert(error.message || "The request could not be completed.");
}

async function initialize() {
    rooms = await api("/rooms");
    displayRooms();
    setActiveView(viewFromHash());

    if (localStorage.getItem("rentmateToken")) {
        try {
            currentUser = await api("/me");
            $("accountButton").textContent = "Dashboard";
            await refreshUserData();
        } catch (error) {
            localStorage.removeItem("rentmateToken");
            if (!error.message.includes("session")) throw error;
            currentUser = null;
        }
    }
}

initialize().catch(error => {
    console.error(error);
    $("resultCount").textContent = "Unable to connect to the RentMate database.";
    $("emptyState").textContent = error.message;
    $("emptyState").classList.remove("hidden");
});
