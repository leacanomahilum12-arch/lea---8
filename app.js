import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";

import {
  getDatabase,
  ref,
  onValue,
  set
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js";

import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";


// =====================================================
// LEA ACTIVITY 8 - FIREBASE CONFIGURATION
// =====================================================

const firebaseConfig = {
  apiKey: "AIzaSyDwL0Xf3YArAz_bW1ntZV7xWzgsxxyO82g",
  authDomain: "leaa-16562.firebaseapp.com",
  databaseURL: "https://leaa-16562-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "leaa-16562",
  storageBucket: "leaa-16562.firebasestorage.app",
  messagingSenderId: "364951684145",
  appId: "1:364951684145:web:d050f211166c5db9c00110",
  measurementId: "G-6BDDQNN76X"
};


// =====================================================
// INITIALIZE FIREBASE
// =====================================================

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const auth = getAuth(app);


// =====================================================
// FIREBASE DATABASE REFERENCES
// =====================================================

const sensorRef = ref(database, "ESP32_Data");

const led1ControlRef = ref(database, "LED_Control/LED1");
const led2ControlRef = ref(database, "LED_Control/LED2");

const led1StatusRef = ref(database, "LED_Status/LED1");
const led2StatusRef = ref(database, "LED_Status/LED2");

const motionRef = ref(database, "Motion_Status/detected");

const emailSettingsRef = ref(database, "emailSettings");


// =====================================================
// VARIABLES
// =====================================================

const $ = (id) => document.getElementById(id);

let allReadings = [];

let sensorChart = null;

let manualLedStates = {
  1: false,
  2: false
};

let actualLedStates = {
  1: false,
  2: false
};

let authReady = false;
let monitoringInitialized = false;
let settingsLoaded = false;
let historyVisible = true;


// =====================================================
// HTML ELEMENTS
// =====================================================

const connectionStatus = $("connectionStatus");
const connectionDot = $("connectionDot");

const historyTable = $("historyTable");

const graphDate = $("graphDate");
const historyDate = $("historyDate");


// =====================================================
// CONNECTION STATUS
// =====================================================

function setConnection(message, connected = false, error = false) {

  connectionStatus.textContent = message;

  connectionDot.classList.toggle(
    "connected",
    connected
  );

  connectionDot.classList.toggle(
    "connection-error",
    error
  );

}


// =====================================================
// FIREBASE AUTHENTICATION
// =====================================================

onAuthStateChanged(auth, (user) => {

  if (user) {

    authReady = true;

    setConnection("Connected to Firebase", true);

    initializeMonitoring();

  } else {

    authReady = false;

    setConnection("Signing in to Firebase...");

    signInAnonymously(auth).catch((error) => {

      console.error("[Firebase Auth Error]", error);

      setConnection(
        "Firebase authentication failed",
        false,
        true
      );

    });

  }

});


// =====================================================
// INITIALIZE MONITORING
// =====================================================

function initializeMonitoring() {

  if (monitoringInitialized) return;

  monitoringInitialized = true;


  // ===================================================
  // SENSOR DATA
  // ===================================================

  onValue(sensorRef, (snapshot) => {

    allReadings = flattenReadings(snapshot.val());

    setConnection("Connected to Firebase", true);

    updateDateOptions();

    if (allReadings.length) {

      const latest = allReadings[allReadings.length - 1];

      $("currentTemperature").textContent =
        `${latest.temperature.toFixed(1)} °C`;

      $("currentHumidity").textContent =
        `${latest.humidity.toFixed(1)} %`;


      if (!graphDate.value) {
        graphDate.value = latest.date;
      }

      if (!historyDate.value) {
        historyDate.value = latest.date;
      }

      renderGraph();

      renderHistory();

    } else {

      $("currentTemperature").textContent = "-- °C";

      $("currentHumidity").textContent = "-- %";

      historyTable.innerHTML =
        '<tr><td colspan="4">No sensor records found.</td></tr>';

      $("recordCount").textContent = "0 records";

      renderGraph();

    }

  }, (error) => {

    console.error("[Sensor Firebase Error]", error);

    setConnection(
      "Firebase connection error",
      false,
      true
    );

  });


  // ===================================================
  // LED 1 MANUAL SETTING
  // ===================================================

  onValue(led1ControlRef, (snapshot) => {

    manualLedStates[1] = snapshot.val() === true;

    updateLedDisplay(1);

  });


  // ===================================================
  // LED 2 MANUAL SETTING
  // ===================================================

  onValue(led2ControlRef, (snapshot) => {

    manualLedStates[2] = snapshot.val() === true;

    updateLedDisplay(2);

  });


  // ===================================================
  // LED 1 ACTUAL STATUS
  // ===================================================

  onValue(led1StatusRef, (snapshot) => {

    actualLedStates[1] = snapshot.val() === true;

    updateLedDisplay(1);

  });


  // ===================================================
  // LED 2 ACTUAL STATUS
  // ===================================================

  onValue(led2StatusRef, (snapshot) => {

    actualLedStates[2] = snapshot.val() === true;

    updateLedDisplay(2);

  });


  // ===================================================
  // PIR MOTION STATUS
  // ===================================================

  onValue(motionRef, (snapshot) => {

    const detected = snapshot.val() === true;

    const el = $("motionStatus");

    el.textContent = detected
      ? "MOTION DETECTED"
      : "NO MOTION";

    el.className = `motion-status ${
      detected ? "motion-active" : "motion-inactive"
    }`;

  });


  // ===================================================
  // EMAIL SETTINGS
  // ===================================================

  onValue(emailSettingsRef, (snapshot) => {

    const s = snapshot.val() || {};

    settingsLoaded = true;

    $("emailEnabled").checked =
      s.emailEnabled === true;

    $("motionAlertEnabled").checked =
      s.motionAlertEnabled !== false;

    $("recipientEmail").value =
      s.recipientEmail || "";

    $("temperatureLow").value =
      s.temperatureLow ?? 20;

    $("temperatureHigh").value =
      s.temperatureHigh ?? 35;

    $("humidityLow").value =
      s.humidityLow ?? 30;

    $("humidityHigh").value =
      s.humidityHigh ?? 80;

    $("emailSettingsStatus").textContent =
      "Settings loaded from Firebase.";

  }, (error) => {

    console.error("[Email Settings Error]", error);

    $("emailSettingsStatus").textContent =
      "Unable to load email settings from Firebase.";

  });

}


// =====================================================
// FLATTEN FIREBASE SENSOR DATA
// =====================================================

function flattenReadings(data) {

  const readings = [];

  if (!data || typeof data !== "object") {
    return readings;
  }

  Object.entries(data).forEach(([date, times]) => {

    if (!times || typeof times !== "object") {
      return;
    }

    Object.entries(times).forEach(([time, value]) => {

      if (
        value &&
        typeof value.temperature === "number" &&
        typeof value.humidity === "number"
      ) {

        readings.push({

          date,

          time,

          temperature: value.temperature,

          humidity: value.humidity

        });

      }

    });

  });

  readings.sort((a, b) =>
    `${a.date} ${a.time}`.localeCompare(
      `${b.date} ${b.time}`
    )
  );

  return readings;

}


// =====================================================
// UPDATE DATE OPTIONS
// =====================================================

function updateDateOptions() {

  const dates = [
    ...new Set(allReadings.map(item => item.date))
  ].sort();

  [graphDate, historyDate].forEach((select) => {

    const previous = select.value;

    select.innerHTML = "";

    if (!dates.length) {

      select.add(
        new Option("No dates available", "")
      );

      return;

    }

    dates.forEach(date => {

      select.add(
        new Option(date, date)
      );

    });

    select.value = dates.includes(previous)
      ? previous
      : dates[dates.length - 1];

  });

}


// =====================================================
// SENSOR GRAPH
// =====================================================

function renderGraph() {

  const canvas = $("sensorChart");

  if (!canvas) return;

  const records = allReadings.filter(
    item => item.date === graphDate.value
  );

  const ctx = canvas.getContext("2d");

  if (sensorChart) {
    sensorChart.destroy();
  }

  sensorChart = new Chart(ctx, {

    type: "line",

    data: {

      labels: records.map(item => item.time),

      datasets: [

        {
          label: "Temperature (°C)",

          data: records.map(item => item.temperature),

          borderColor: "#38d9f5",

          backgroundColor: "rgba(56,217,245,0.12)",

          tension: 0.3,

          fill: false
        },

        {
          label: "Humidity (%)",

          data: records.map(item => item.humidity),

          borderColor: "#a78bfa",

          backgroundColor: "rgba(167,139,250,0.12)",

          tension: 0.3,

          fill: false
        }

      ]

    },

    options: {

      responsive: true,

      maintainAspectRatio: false,

      interaction: {
        intersect: false,
        mode: "index"
      },

      plugins: {

        legend: {
          labels: {
            color: "#cbd5e1"
          }
        }

      },

      scales: {

        x: {
          ticks: {
            color: "#94a3b8"
          },
          grid: {
            color: "rgba(148,163,184,.12)"
          }
        },

        y: {
          beginAtZero: true,
          ticks: {
            color: "#94a3b8"
          },
          grid: {
            color: "rgba(148,163,184,.12)"
          }
        }

      }

    }

  });

}


// =====================================================
// SENSOR HISTORY
// =====================================================

function renderHistory() {

  const records = allReadings.filter(
    item => item.date === historyDate.value
  );

  if (!records.length) {

    historyTable.innerHTML =
      '<tr><td colspan="4">No records for this date.</td></tr>';

    $("recordCount").textContent = "0 records";

    return;

  }

  historyTable.innerHTML = records
    .slice()
    .reverse()
    .map(item => `

      <tr>

        <td>${escapeHTML(item.date)}</td>

        <td>${escapeHTML(item.time)}</td>

        <td>${item.temperature.toFixed(1)} °C</td>

        <td>${item.humidity.toFixed(1)} %</td>

      </tr>

    `)
    .join("");

  $("recordCount").textContent =
    `${records.length} ${
      records.length === 1 ? "record" : "records"
    }`;

}


// =====================================================
// HTML ESCAPE
// =====================================================

function escapeHTML(value) {

  return String(value).replace(/[&<>"']/g, (char) => ({

    "&": "&amp;",

    "<": "&lt;",

    ">": "&gt;",

    '"': "&quot;",

    "'": "&#39;"

  })[char]);

}


// =====================================================
// DATE SELECTORS
// =====================================================

graphDate.addEventListener("change", renderGraph);

historyDate.addEventListener("change", renderHistory);


// =====================================================
// SHOW / HIDE HISTORY
// =====================================================

$("toggleHistory").addEventListener("click", () => {

  historyVisible = !historyVisible;

  $("historyContent").classList.toggle(
    "hidden",
    !historyVisible
  );

  $("toggleHistory").textContent = historyVisible
    ? "Hide History"
    : "Show History";

});


// =====================================================
// UPDATE LED DISPLAY
// =====================================================

function updateLedDisplay(n) {

  const actual = actualLedStates[n];

  const manual = manualLedStates[n];

  const status = $(`relay${n}Status`);

  const manualStatus = $(`relay${n}Manual`);

  const button = $(`relay${n}Button`);

  if (!status || !manualStatus || !button) {
    return;
  }

  status.textContent = actual ? "ON" : "OFF";

  status.className = `relay-state ${
    actual ? "on" : "off"
  }`;

  manualStatus.textContent =
    `Manual Setting: ${manual ? "ON" : "OFF"}`;

  button.textContent = manual
    ? "TURN MANUAL OFF"
    : "TURN MANUAL ON";

}


// =====================================================
// LED CONTROL
// =====================================================

async function toggleLed(ledNumber) {

  const message = $("ledMessage");

  if (!authReady) {

    message.textContent =
      "Connecting to Firebase. Please wait.";

    return;

  }

  if (ledNumber !== 1 && ledNumber !== 2) {
    return;
  }

  const button = $(`relay${ledNumber}Button`);

  button.disabled = true;

  try {

    const nextState = !manualLedStates[ledNumber];

    await set(
      ref(database, `LED_Control/LED${ledNumber}`),
      nextState
    );

    message.textContent =
      `LED ${ledNumber} manual setting: ${
        nextState ? "ON" : "OFF"
      }.`;

  } catch (error) {

    console.error("[LED CONTROL ERROR]", error);

    message.textContent =
      "Unable to send LED command. Check Firebase connection and database rules.";

  } finally {

    button.disabled = false;

  }

}


// =====================================================
// SAVE EMAIL SETTINGS
// =====================================================

async function saveEmailSettings() {

  const status = $("emailSettingsStatus");

  const saveButton = $("saveEmailSettings");

  if (!authReady || !settingsLoaded) {

    status.textContent =
      "Please wait for Firebase settings to load.";

    return;

  }

  const recipientEmail =
    $("recipientEmail").value.trim();

  const temperatureLow =
    Number($("temperatureLow").value);

  const temperatureHigh =
    Number($("temperatureHigh").value);

  const humidityLow =
    Number($("humidityLow").value);

  const humidityHigh =
    Number($("humidityHigh").value);


  // CHECK VALID NUMBERS

  if (
    ![
      temperatureLow,
      temperatureHigh,
      humidityLow,
      humidityHigh
    ].every(Number.isFinite)
  ) {

    status.textContent =
      "Please enter valid threshold numbers.";

    return;

  }


  // TEMPERATURE VALIDATION

  if (temperatureLow >= temperatureHigh) {

    status.textContent =
      "Temperature Low must be lower than Temperature High.";

    return;

  }


  // HUMIDITY VALIDATION

  if (
    humidityLow < 0 ||
    humidityHigh > 100 ||
    humidityLow >= humidityHigh
  ) {

    status.textContent =
      "Humidity thresholds must be 0–100, and Low must be lower than High.";

    return;

  }


  // EMAIL VALIDATION

  if (
    $("emailEnabled").checked &&
    (
      !recipientEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)
    )
  ) {

    status.textContent =
      "Enter a valid recipient email before enabling email alerts.";

    return;

  }


  // SETTINGS OBJECT

  const settings = {

    emailEnabled:
      $("emailEnabled").checked,

    motionAlertEnabled:
      $("motionAlertEnabled").checked,

    recipientEmail,

    temperatureLow,

    temperatureHigh,

    humidityLow,

    humidityHigh

  };


  saveButton.disabled = true;

  status.textContent = "Saving settings...";


  try {

    await set(emailSettingsRef, settings);

    status.textContent =
      "Email settings saved successfully to Firebase.";

  } catch (error) {

    console.error("[SAVE EMAIL SETTINGS ERROR]", error);

    status.textContent =
      "Unable to save settings. Check Firebase database rules.";

  } finally {

    saveButton.disabled = false;

  }

}


// =====================================================
// EMAIL SETTINGS BUTTON
// =====================================================

$("saveEmailSettings").addEventListener(
  "click",
  saveEmailSettings
);


// =====================================================
// GLOBAL LED FUNCTION
// =====================================================

window.toggleLed = toggleLed;


// =====================================================
// SYSTEM STARTED
// =====================================================

console.log(
  "[SYSTEM] Lea Activity 8 Monitoring System Loaded."
);