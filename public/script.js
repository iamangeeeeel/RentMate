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
    if (view === "student" && (!currentUser || currentUser.role !== "student")) view = "rooms";
    if (view === "admin" && (!currentUser || currentUser.role !== "admin")) view = "rooms";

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
        if (view === "student" || view === "admin") {
            if (!currentUser) {
                $("accountModal").classList.remove("hidden");
                showLogin();
                return;
            }
            if ((view === "admin") !== (currentUser.role === "admin")) {
                showRequestError(new Error("You do not have permission to view this dashboard."));
                return;
            }
            if (window.location.hash !== hash) window.history.pushState(null, "", hash);
            dashboard().catch(showRequestError);
            return;
        }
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
$("studentLogoutButton").addEventListener("click", logout);
$("adminLogoutButton").addEventListener("click", logout);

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

    if (currentUser.role === "student") {
        setActiveView("student");
        $("studentDashboard").querySelector(".dashboard-card > h3").textContent =
            `Welcome, ${currentUser.name}!`;
        $("studentBookingCount").textContent = bookings.length;
        $("studentPendingCount").textContent =
            bookings.filter(booking => booking.payment === "Pending Verification").length;
        $("studentApprovedCount").textContent =
            bookings.filter(booking => booking.status === "Approved").length;
        $("studentBookingList").innerHTML = bookings.map(booking => `
            <article>
                <strong>${escapeHtml(booking.room)}</strong>
                <p>Status: ${escapeHtml(booking.status)}</p>
                <p>Payment: ${escapeHtml(booking.payment)}</p>
                ${booking.status !== "Rejected" && booking.payment === "Not Paid"
                    ? `<button class="primary-button" type="button" data-action="pay" data-id="${Number(booking.id)}">Pay Now</button>` : ""}
            </article>
        `).join("") || "<p>No bookings available.</p>";
        $("paymentHistory").innerHTML = payments.map(payment => `
            <article>
                <strong>${money(payment.amount)} - ${escapeHtml(payment.status)}</strong>
                <p>${escapeHtml(payment.method)} · Reference: ${escapeHtml(payment.reference)}</p>
            </article>
        `).join("") || "<p>No payment transactions yet.</p>";
        return;
    }

    setActiveView("admin");
    $("adminDashboard").querySelector(".dashboard-card > h3").textContent =
        `Welcome, ${currentUser.name}!`;
    $("adminStudentCount").textContent = users.length;
    $("adminRoomCount").textContent = rooms.length;
    $("adminBookingCount").textContent = bookings.length;
    $("adminRoomList").innerHTML = rooms.map(room => `
        <article><strong>${escapeHtml(room.name)}</strong><p>${escapeHtml(room.location)} · ${money(room.price)} / month</p></article>
    `).join("") || "<p>No boarding house listings.</p>";
    $("adminStudentList").innerHTML = users.map(user => `
        <article><strong>${escapeHtml(user.name)}</strong><p>${escapeHtml(user.email)}</p></article>
    `).join("") || "<p>No registered students.</p>";
    $("adminBookingList").innerHTML = bookings.map(booking => `
        <article>
            <strong>${escapeHtml(booking.room)} · ${escapeHtml(booking.name)}</strong>
            <p>${escapeHtml(booking.email)} · ${escapeHtml(booking.status)} · ${money(booking.amount)}</p>
            ${booking.status === "Pending" ? `
                <button class="primary-button" type="button" data-action="approve" data-id="${Number(booking.id)}">Approve</button>
                <button class="primary-button" type="button" data-action="reject" data-id="${Number(booking.id)}">Reject</button>` : ""}
        </article>
    `).join("") || "<p>No student bookings yet.</p>";
    $("adminPaymentList").innerHTML = payments.map(payment => `
        <article>
            <strong>${escapeHtml(payment.name)} · ${money(payment.amount)}</strong>
            <p>${escapeHtml(payment.method)} · Reference: ${escapeHtml(payment.reference)} · ${escapeHtml(payment.status)}</p>
            ${payment.status !== "Verified"
                ? `<button class="primary-button" type="button" data-action="verify" data-id="${Number(payment.id)}">Verify Payment</button>` : ""}
        </article>
    `).join("") || "<p>No payment transactions yet.</p>";
}

$("studentBookingList").addEventListener("click", event => {
    const button = event.target.closest("[data-action='pay']");
    if (button) pay(Number(button.dataset.id));
});

$("adminBookingList").addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (button) updateBooking(Number(button.dataset.id), button.dataset.action === "approve" ? "Approved" : "Rejected");
});

$("adminPaymentList").addEventListener("click", event => {
    const button = event.target.closest("[data-action='verify']");
    if (button) verify(Number(button.dataset.id));
});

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

    setActiveView("student");
    window.history.pushState(null, "", "#payment");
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
        await dashboard();
        setActiveView("student");
        window.history.pushState(null, "", "#payment");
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
        $("accountButton").textContent = "Login";
        setActiveView("rooms");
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

    if (localStorage.getItem("rentmateToken")) {
        try {
            currentUser = await api("/me");
            $("accountButton").textContent = "Dashboard";
            if (viewFromHash() === "student" || viewFromHash() === "admin") {
                await dashboard();
            } else {
                await refreshUserData();
                setActiveView(viewFromHash());
            }
        } catch (error) {
            localStorage.removeItem("rentmateToken");
            if (!error.message.includes("session")) throw error;
            currentUser = null;
            setActiveView("rooms");
        }
    } else {
        setActiveView(viewFromHash());
    }
}

initialize().catch(error => {
    console.error(error);
    $("resultCount").textContent = "Unable to connect to the RentMate database.";
    $("emptyState").textContent = error.message;
    $("emptyState").classList.remove("hidden");
});
