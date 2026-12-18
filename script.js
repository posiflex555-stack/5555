/*==================================================
        DRIVER PRO V3
        مطاعم ومطابخ سحايب ديرتي
        بيانات كل شهر وسنة مستقلة، وأسماء السواقين
        مشتركة بين الشهور.
==================================================*/

//==============================
// عناصر الصفحة
//==============================

const driversBody = document.getElementById("driversBody");
const monthSelect = document.getElementById("month");
const yearSelect = document.getElementById("year");
const addDriverBtn = document.getElementById("addDriverBtn");
const clearDataBtn = document.getElementById("clearDataBtn");
const exportBtn = document.getElementById("exportBtn");
const importBtn = document.getElementById("importBtn");
const importFile = document.getElementById("importFile");
const searchDriver = document.getElementById("searchDriver");
const dayModal = document.getElementById("dayModal");
const modalTitle = document.getElementById("modalTitle");

const meatValue = document.getElementById("meatValue");
const orderValue = document.getElementById("orderValue");
const notes = document.getElementById("notes");

const saveDay = document.getElementById("saveDay");
const closeModal = document.getElementById("closeModal");

//==============================
// التخزين
//==============================

// الصيغة الجديدة: { version:3, drivers:[{ id, name, months:{ "2026-12":[31 يوم] } }] }
const STORAGE_KEY = "deerty_driver_monthly_v3";
// الصيغة القديمة: مصفوفة سواقين بأيام واحدة لكل الشهور (تُرحَّل للشهر الحالي)
const LEGACY_KEY = "deerty_driver_monthly_v2";

let state = { version: 3, drivers: [] };

let currentDriver = -1;
let currentDay = -1;

function monthKey(month, year) {
    return year + "-" + String(month).padStart(2, "0");
}

function selectedMonth() { return Number(monthSelect.value); }
function selectedYear() { return Number(yearSelect.value); }
function selectedKey() { return monthKey(selectedMonth(), selectedYear()); }

function daysInMonth(month, year) {
    return new Date(year, month, 0).getDate();
}

function emptyDay() {
    return { meat: 0, orders: 0, notes: "" };
}

function emptyMonth() {
    return Array.from({ length: 31 }, emptyDay);
}

function cleanNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

// تطبيع أيام أي مصدر (قديم أو مستورد) إلى 31 يومًا سليمًا
function normalizeDays(days) {
    const result = emptyMonth();
    if (!Array.isArray(days)) return result;
    for (let i = 0; i < 31; i++) {
        const d = days[i];
        if (d && typeof d === "object") {
            result[i] = {
                meat: cleanNumber(d.meat),
                orders: cleanNumber(d.orders),
                notes: typeof d.notes === "string" ? d.notes : ""
            };
        }
    }
    return result;
}

// التحقق من شكل البيانات وتطبيعها، أو إرجاع null إذا كانت تالفة
function normalizeState(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.drivers)) {
        return null;
    }
    const drivers = [];
    raw.drivers.forEach(function (d, index) {
        if (!d || typeof d !== "object" || typeof d.name !== "string" || !d.name.trim()) {
            return;
        }
        const months = {};
        if (d.months && typeof d.months === "object") {
            Object.keys(d.months).forEach(function (key) {
                if (/^\d{4}-\d{2}$/.test(key)) {
                    months[key] = normalizeDays(d.months[key]);
                }
            });
        }
        drivers.push({
            id: typeof d.id === "string" && d.id ? d.id : "d" + Date.now() + "_" + index,
            name: d.name.trim(),
            months: months
        });
    });
    return { version: 3, drivers: drivers };
}

// ترحيل الصيغة القديمة إلى الشهر الحالي حتى لا تضيع الأرقام
function migrateLegacy() {
    let legacy = null;
    try {
        const raw = localStorage.getItem(LEGACY_KEY);
        if (!raw) return null;
        legacy = JSON.parse(raw);
    } catch (e) {
        return null;
    }
    if (!Array.isArray(legacy)) return null;

    const now = new Date();
    const key = monthKey(now.getMonth() + 1, now.getFullYear());
    const drivers = [];
    legacy.forEach(function (d, index) {
        if (!d || typeof d.name !== "string" || !d.name.trim()) return;
        const months = {};
        months[key] = normalizeDays(d.days);
        drivers.push({
            id: "d" + Date.now() + "_" + index,
            name: d.name.trim(),
            months: months
        });
    });
    return { version: 3, drivers: drivers };
}

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        alert("تعذر حفظ البيانات في الجهاز. صدّر نسخة احتياطية وتأكد من مساحة التخزين.");
    }
}

function loadData() {
    let raw = null;
    try {
        raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
        raw = null;
    }

    if (raw) {
        try {
            const parsed = normalizeState(JSON.parse(raw));
            if (parsed) {
                state = parsed;
                return;
            }
        } catch (e) { /* بيانات تالفة: نكمل للترحيل/البداية دون إيقاف البرنامج */ }
        // نسخة تالفة: احتفظ بها جانبًا ولا تمسحها، وابدأ من القديمة أو فارغًا
        try { localStorage.setItem(STORAGE_KEY + "_corrupt_backup", raw); } catch (e) {}
    }

    const migrated = migrateLegacy();
    if (migrated) {
        state = migrated;
        saveData();
        return;
    }

    // أول تشغيل بلا أي بيانات سابقة فقط
    state = { version: 3, drivers: [createDriver("فؤاد")] };
    saveData();
}

function createDriver(name) {
    return {
        id: "d" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        name: name,
        months: {}
    };
}

// أيام سائق في شهر معيّن، تُنشأ فارغة عند أول طلب
function driverDays(driver, key) {
    if (!driver.months[key]) {
        driver.months[key] = emptyMonth();
    }
    return driver.months[key];
}

// مجموع سائق في شهر معيّن، بأيام الشهر الفعلية فقط
function driverTotals(driver, month, year) {
    const days = driverDays(driver, monthKey(month, year));
    const dim = daysInMonth(month, year);
    let meat = 0, orders = 0;
    for (let i = 0; i < dim; i++) {
        meat += cleanNumber(days[i].meat);
        orders += cleanNumber(days[i].orders);
    }
    return { meat: meat, orders: orders, total: meat + orders };
}

//==============================
// إنشاء السنوات والشهر الحالي
//==============================

const currentYear = new Date().getFullYear();

for (let y = currentYear - 5; y <= currentYear + 5; y++) {
    const option = document.createElement("option");
    option.value = y;
    option.textContent = y;
    if (y === currentYear) option.selected = true;
    yearSelect.appendChild(option);
}

monthSelect.value = String(new Date().getMonth() + 1);

//==============================
// رسم الجدول
//==============================

function renderTable() {
    const month = selectedMonth();
    const year = selectedYear();
    const dim = daysInMonth(month, year);
    const key = selectedKey();
    const searchText = searchDriver.value.trim().toLowerCase();

    driversBody.innerHTML = "";

    state.drivers.forEach(function (driver, driverIndex) {
        const tr = document.createElement("tr");
        if (searchText && !driver.name.toLowerCase().includes(searchText)) {
            tr.style.display = "none";
        }

        const tdName = document.createElement("td");
        tdName.className = "driver-name";
        tdName.dataset.driver = driverIndex;
        tdName.title = "نقرتان لتعديل الاسم";
        tdName.textContent = driver.name;
        tr.appendChild(tdName);

        const days = driverDays(driver, key);

        for (let dayIndex = 0; dayIndex < 31; dayIndex++) {
            const day = days[dayIndex];
            const td = document.createElement("td");
            td.className = "day";
            td.dataset.driver = driverIndex;
            td.dataset.day = dayIndex;
            if (dayIndex >= dim) td.style.display = "none";

            const meatDiv = document.createElement("div");
            meatDiv.textContent = day.meat ? day.meat : "";
            const ordersDiv = document.createElement("div");
            ordersDiv.textContent = day.orders ? day.orders : "";
            td.appendChild(meatDiv);
            td.appendChild(ordersDiv);

            if (day.notes && day.notes.trim()) {
                const mark = document.createElement("span");
                mark.className = "note-mark";
                mark.textContent = "📝";
                mark.title = day.notes;
                td.appendChild(mark);
            }

            tr.appendChild(td);
        }

        const totals = driverTotals(driver, month, year);

        const tdMeat = document.createElement("td");
        tdMeat.className = "total";
        tdMeat.textContent = totals.meat.toFixed(2);
        tr.appendChild(tdMeat);

        const tdOrders = document.createElement("td");
        tdOrders.className = "total";
        tdOrders.textContent = totals.orders.toFixed(2);
        tr.appendChild(tdOrders);

        const tdGrand = document.createElement("td");
        tdGrand.className = "total";
        tdGrand.textContent = totals.total.toFixed(2);
        tr.appendChild(tdGrand);

        const tdDelete = document.createElement("td");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "🗑️";
        btn.title = "حذف السائق";
        btn.onclick = function () {
            if (confirm("هل تريد حذف السائق «" + driver.name + "» وبياناته في كل الشهور؟")) {
                state.drivers.splice(driverIndex, 1);
                saveData();
                renderTable();
            }
        };
        tdDelete.appendChild(btn);
        tr.appendChild(tdDelete);

        driversBody.appendChild(tr);
    });

    updateMonthDays();
    updateDashboard();
}

// إخفاء أعمدة الأيام الزائدة عن الشهر المختار في الترويسة والصفوف
function updateMonthDays() {
    const dim = daysInMonth(selectedMonth(), selectedYear());
    document.querySelectorAll("#driversTable tr").forEach(function (row) {
        for (let i = 1; i <= 31; i++) {
            const cell = row.cells[i];
            if (cell) cell.style.display = i <= dim ? "" : "none";
        }
    });
}

//==============================
// إضافة سائق
//==============================

addDriverBtn.onclick = function () {
    const name = prompt("أدخل اسم السائق");
    if (!name || name.trim() === "") return;
    const clean = name.trim();
    if (state.drivers.some(function (d) { return d.name === clean; })) {
        alert("يوجد سائق بنفس الاسم");
        return;
    }
    state.drivers.push(createDriver(clean));
    saveData();
    renderTable();
};

//==============================
// فتح نافذة إدخال اليوم
//==============================

document.addEventListener("click", function (e) {
    const cell = e.target.closest ? e.target.closest(".day") : null;
    if (!cell || !driversBody.contains(cell)) return;

    currentDriver = Number(cell.dataset.driver);
    currentDay = Number(cell.dataset.day);

    const driver = state.drivers[currentDriver];
    if (!driver) return;
    const data = driverDays(driver, selectedKey())[currentDay];

    const monthName = monthSelect.options[monthSelect.selectedIndex].text;
    modalTitle.textContent =
        driver.name + " — اليوم " + (currentDay + 1) + " " + monthName + " " + selectedYear();

    meatValue.value = data.meat || "";
    orderValue.value = data.orders || "";
    notes.value = data.notes || "";

    dayModal.style.display = "flex";
});

//==============================
// حفظ بيانات اليوم
//==============================

saveDay.onclick = function () {
    const driver = state.drivers[currentDriver];
    if (!driver || currentDay < 0) return;

    const meat = parseFloat(meatValue.value) || 0;
    const orders = parseFloat(orderValue.value) || 0;
    if (meat < 0 || orders < 0) {
        alert("لا تُقبل القيم السالبة");
        return;
    }

    const day = driverDays(driver, selectedKey())[currentDay];
    day.meat = meat;
    day.orders = orders;
    day.notes = notes.value;

    saveData();
    dayModal.style.display = "none";
    renderTable();
};

closeModal.onclick = function () {
    dayModal.style.display = "none";
};

dayModal.addEventListener("click", function (e) {
    if (e.target === dayModal) dayModal.style.display = "none";
});

document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") dayModal.style.display = "none";
});

//==============================
// البحث عن السائق (يبقى بعد الحفظ وإعادة الرسم)
//==============================

searchDriver.addEventListener("input", renderTable);

//==============================
// تعديل اسم السائق
//==============================

document.addEventListener("dblclick", function (e) {
    const cell = e.target.closest ? e.target.closest("td.driver-name") : null;
    if (!cell) return;
    const index = Number(cell.dataset.driver);
    const driver = state.drivers[index];
    if (!driver) return;

    const newName = prompt("تعديل اسم السائق", driver.name);
    if (!newName || newName.trim() === "") return;
    const clean = newName.trim();
    if (state.drivers.some(function (d, i) { return i !== index && d.name === clean; })) {
        alert("يوجد سائق بنفس الاسم");
        return;
    }
    driver.name = clean;
    saveData();
    renderTable();
});

//==============================
// تغيير الشهر أو السنة
//==============================

monthSelect.addEventListener("change", renderTable);
yearSelect.addEventListener("change", renderTable);

//==============================
// تحديث الإحصائيات (الشهر المختار فقط)
//==============================

function updateDashboard() {
    let meat = 0, orders = 0;
    state.drivers.forEach(function (driver) {
        const t = driverTotals(driver, selectedMonth(), selectedYear());
        meat += t.meat;
        orders += t.orders;
    });

    document.getElementById("driversCount").textContent = state.drivers.length;
    document.getElementById("totalMeat").textContent = meat.toFixed(2);
    document.getElementById("totalOrders").textContent = orders.toFixed(2);
    document.getElementById("grandTotal").textContent = (meat + orders).toFixed(2);
}

//==============================
// تصفير بيانات الشهر المختار فقط
//==============================

clearDataBtn.onclick = function () {
    const monthName = monthSelect.options[monthSelect.selectedIndex].text;
    if (!confirm("هل تريد تصفير بيانات شهر " + monthName + " " + selectedYear() + " فقط؟ باقي الشهور لن تتأثر.")) {
        return;
    }
    const key = selectedKey();
    state.drivers.forEach(function (driver) {
        driver.months[key] = emptyMonth();
    });
    saveData();
    renderTable();
    alert("✅ تم تصفير بيانات " + monthName + " " + selectedYear());
};

//==============================
// نسخة احتياطية: تصدير واستيراد JSON
//==============================

exportBtn.onclick = function () {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const now = new Date();
    a.href = url;
    a.download = "deerty-drivers-backup-" +
        now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" +
        String(now.getDate()).padStart(2, "0") + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
};

importBtn.onclick = function () {
    importFile.value = "";
    importFile.click();
};

importFile.addEventListener("change", function () {
    const file = importFile.files && importFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
        let parsed = null;
        try {
            parsed = normalizeState(JSON.parse(String(reader.result)));
        } catch (e) {
            parsed = null;
        }
        if (!parsed) {
            alert("الملف غير صالح، لم يتغير شيء");
            return;
        }
        if (!confirm("استيراد النسخة سيستبدل البيانات الحالية كلها. متابعة؟")) return;
        state = parsed;
        saveData();
        renderTable();
        alert("✅ تم استيراد النسخة الاحتياطية");
    };
    reader.onerror = function () { alert("تعذر قراءة الملف"); };
    reader.readAsText(file);
});

//==============================
// بيانات الطباعة: الشهر المختار والبحث الحالي
// (يستدعيها print.js دون تغيير أسلوب التدوير)
//==============================

window.getDriversForPrint = function (month, year) {
    const key = monthKey(month, year);
    const searchText = searchDriver.value.trim().toLowerCase();
    return state.drivers
        .filter(function (driver) {
            return !searchText || driver.name.toLowerCase().includes(searchText);
        })
        .map(function (driver) {
            return { name: driver.name, days: driverDays(driver, key) };
        });
};

//==============================
// تشغيل البرنامج
//==============================

loadData();
renderTable();
