
// RENTMATE JAVASCRIPT

const $ = id => document.getElementById(id);

let rooms = JSON.parse(localStorage.getItem("rooms")) || [
    {id:1, name:"Affordable Boarding House", location:"Mamburao", price:1500, type:"Shared Room", contact:"09123456789", description:"Affordable room for students."},
    {id:2, name:"Private Room", location:"Mamburao", price:2500, type:"Private Room", contact:"09987654321", description:"Clean and comfortable room."}
];

let users = JSON.parse(localStorage.getItem("users")) || [];
let bookings = JSON.parse(localStorage.getItem("bookings")) || [];
let payments = JSON.parse(localStorage.getItem("payments")) || [];
let currentUser = JSON.parse(localStorage.getItem("currentUser")) || null;
let selectedRoom = null;

function save() {
    localStorage.setItem("rooms", JSON.stringify(rooms));
    localStorage.setItem("users", JSON.stringify(users));
    localStorage.setItem("bookings", JSON.stringify(bookings));
    localStorage.setItem("payments", JSON.stringify(payments));
    localStorage.setItem("currentUser", JSON.stringify(currentUser));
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

        if (window.location.hash !== hash) {
            window.history.pushState(null, "", hash);
        }

        setActiveView(view);
        window.scrollTo({top: 0, behavior: "smooth"});
    });
});

window.addEventListener("popstate", () => setActiveView(viewFromHash()));

// DISPLAY ROOMS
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
                <h3>${room.name}</h3>
                <p class="room-location">📍 ${room.location}</p>
                <span class="room-type">${room.type}</span>
                <p class="room-price">${money(room.price)} / month</p>
                <button class="details-button">View Details</button>
            </div>`;

        card.querySelector("button").onclick = () => showRoom(room.id);
        $("roomGrid").appendChild(card);
    });
}

// SEARCH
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

// ROOM DETAILS
function showRoom(id) {
    selectedRoom = rooms.find(room => room.id === id);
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

// LOGIN AND REGISTER
$("accountButton").onclick = () => {
    $("accountModal").classList.remove("hidden");
    showLogin();
};

$("closeAccount").onclick = () => $("accountModal").classList.add("hidden");

function showLogin() {
    $("accountContent").innerHTML = `
        <h2>Login</h2>
        <form id="loginForm">
            <input id="loginEmail" type="email" placeholder="Email" required>
            <input id="loginPassword" type="password" placeholder="Password" required>
            <button type="submit">Login</button>
        </form>
        <p id="loginMessage"></p>
        <a href="#" id="showRegister">Create Account</a>
        <p>Admin: admin@rentmate.com / admin123</p>`;

    $("loginForm").onsubmit = login;
    $("showRegister").onclick = e => {
        e.preventDefault();
        showRegister();
    };
}

function showRegister() {
    $("accountContent").innerHTML = `
        <h2>Student Registration</h2>
        <form id="registerForm">
            <input id="regName" placeholder="Full Name" required>
            <input id="regEmail" type="email" placeholder="Email" required>
            <input id="regPassword" type="password" placeholder="Password" required>
            <button type="submit">Register</button>
        </form>
        <p id="regMessage"></p>
        <a href="#" id="showLogin">Back to Login</a>`;

    $("registerForm").onsubmit = e => {
        e.preventDefault();

        const email = $("regEmail").value.toLowerCase();

        if (users.some(u => u.email === email)) {
            $("regMessage").textContent = "Email already exists.";
            return;
        }

        users.push({
            name: $("regName").value,
            email,
            password: $("regPassword").value,
            role: "student"
        });

        save();
        alert("Registration successful!");
        showLogin();
    };

    $("showLogin").onclick = e => {
        e.preventDefault();
        showLogin();
    };
}

function login(e) {
    e.preventDefault();

    const email = $("loginEmail").value.toLowerCase();
    const password = $("loginPassword").value;

    if (email === "admin@rentmate.com" && password === "admin123") {
        currentUser = {name:"Admin", email, role:"admin"};
    } else {
        currentUser = users.find(u => u.email === email && u.password === password);
    }

    if (!currentUser) {
        $("loginMessage").textContent = "Incorrect email or password.";
        return;
    }

    save();
    $("accountModal").classList.add("hidden");
    $("accountButton").textContent = "Dashboard";
    dashboard();
}

// DASHBOARD
function dashboard() {
    if (!currentUser) return;

    $("dashboardModal").classList.remove("hidden");

    if (currentUser.role === "student") {
        const mine = bookings.filter(b => b.email === currentUser.email);

        $("dashboardContent").innerHTML = `
            <h2>Student Dashboard</h2>
            <p>Welcome, ${currentUser.name}!</p>
            <h3>My Bookings</h3>
            ${mine.map(b => `
                <p>${b.room} - ${b.status}</p>
                <p>Payment: ${b.payment}</p>
                <button onclick="pay(${b.id})">Pay Now</button>
            `).join("") || "No bookings yet."}
            <button onclick="logout()">Logout</button>`;
    } else {
        $("dashboardContent").innerHTML = `
            <h2>Admin Dashboard</h2>
            <p>Students: ${users.length}</p>
            <p>Rooms: ${rooms.length}</p>
            <p>Bookings: ${bookings.length}</p>
            <h3>Bookings</h3>
            ${bookings.map(b => `
                <p>${b.room} - ${b.name} - ${b.status}</p>
                <button onclick="approve(${b.id})">Approve</button>
                <button onclick="reject(${b.id})">Reject</button>
            `).join("") || "No bookings yet."}
            <h3>Payments</h3>
            ${payments.map(p => `
                <p>${p.name} - ${money(p.amount)} - ${p.status}</p>
                <button onclick="verify(${p.id})">Verify Payment</button>
            `).join("") || "No payments yet."}
            <button onclick="logout()">Logout</button>`;
    }
}

$("closeDashboard").onclick = () => $("dashboardModal").classList.add("hidden");

// BOOK ROOM
$("bookRoomButton").onclick = () => {
    if (!currentUser || currentUser.role !== "student") {
        alert("Please login as a student first.");
        $("roomModal").classList.add("hidden");
        $("accountModal").classList.remove("hidden");
        showLogin();
        return;
    }

    if (bookings.some(b => b.roomId === selectedRoom.id &&
        b.email === currentUser.email && b.status !== "Rejected")) {
        alert("You already booked this room.");
        return;
    }

    bookings.push({
        id: Date.now(),
        roomId: selectedRoom.id,
        room: selectedRoom.name,
        name: currentUser.name,
        email: currentUser.email,
        amount: selectedRoom.price,
        status: "Pending",
        payment: "Not Paid"
    });

    save();
    $("roomModal").classList.add("hidden");
    alert("Booking submitted!");
    dashboard();
};

// PAYMENT
function pay(id) {
    const booking = bookings.find(b => b.id === id);
    if (!booking) return;

    $("dashboardModal").classList.add("hidden");
    setActiveView("student");
    $("payment").scrollIntoView({behavior:"smooth"});

    $("paymentBooking").innerHTML =
        `<option value="${id}">${booking.room}</option>`;
    $("paymentAmount").value = booking.amount;
}

$("paymentForm").onsubmit = e => {
    e.preventDefault();

    if (!currentUser || currentUser.role !== "student") return;

    const id = Number($("paymentBooking").value);
    const booking = bookings.find(b => b.id === id);
    const amount = Number($("paymentAmount").value);

    if (!booking || booking.email !== currentUser.email ||
        amount !== booking.amount) {
        $("paymentMessage").textContent = "Invalid booking or amount.";
        return;
    }

    payments.push({
        id: Date.now(),
        bookingId: id,
        name: currentUser.name,
        amount,
        method: $("paymentMethod").value,
        reference: $("paymentReference").value,
        status: "Pending Verification"
    });

    booking.payment = "Pending Verification";
    save();
    $("paymentForm").reset();
    $("paymentMessage").textContent = "Payment submitted for verification!";
};

// ADMIN ACTIONS
function approve(id) {
    const b = bookings.find(b => b.id === id);
    if (b) b.status = "Approved";
    save();
    dashboard();
}

function reject(id) {
    const b = bookings.find(b => b.id === id);
    if (b) b.status = "Rejected";
    save();
    dashboard();
}

function verify(id) {
    const p = payments.find(p => p.id === id);
    if (!p) return;

    p.status = "Verified";

    const b = bookings.find(b => b.id === p.bookingId);
    if (b) b.payment = "Verified";

    save();
    dashboard();
}

// ADD ROOM - ADMIN ONLY
$("listingForm").onsubmit = e => {
    e.preventDefault();

    if (!currentUser || currentUser.role !== "admin") {
        $("formMessage").textContent = "Admin login required to add listings.";
        return;
    }

    rooms.push({
        id: Date.now(),
        name: $("roomName").value,
        location: $("roomLocation").value,
        price: Number($("roomPrice").value),
        type: $("roomType").value,
        contact: $("roomContact").value,
        description: $("roomDescription").value
    });

    save();
    displayRooms();
    $("listingForm").reset();
    $("formMessage").textContent = "Room added successfully!";
};

function logout() {
    currentUser = null;
    save();
    $("dashboardModal").classList.add("hidden");
    $("accountButton").textContent = "Login";
    alert("Logged out successfully!");
}

// INITIAL DISPLAY
displayRooms();
setActiveView(viewFromHash());

if (currentUser) {
    $("accountButton").textContent = "Dashboard";
}
