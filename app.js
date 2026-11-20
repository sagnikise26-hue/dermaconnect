const SIGNS = [
  ["asym", "Asymmetry or irregular border", "One half does not match the other, or edges appear notched, scalloped, or poorly defined."],
  ["color", "Color variation", "Multiple shades (tan, dark brown, black, pink, red, or white) within the same lesion."],
  ["diam", "Diameter > 6 mm or enlarging", "Wider than a pencil eraser (6 mm) or noticeably increasing in width."],
  ["evo", "Recent change (Evolving)", "Perceptible change in size, shape, surface elevation, or color over recent weeks."],
  ["sym", "Surface symptoms", "Spontaneous bleeding, oozing, crusting, non-healing ulceration, itching, or tenderness."]
];

const LABEL = {
  asym: "Asymmetry / irregular border",
  color: "Color variation (multiple shades)",
  diam: "Diameter > 6 mm or enlarging",
  evo: "Evolving (recent change in size, shape, or elevation)",
  sym: "Active symptoms (bleeding, oozing, crusting, or tenderness)"
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const st = { sex: "", dur: "" };
let accessCode = "";
let roomUrl = "";

function setView(view) {
  $("#homeView").classList.toggle("hide", view !== "home");
  $("#trackView").classList.toggle("hide", view !== "track");
  $("#assessmentView").classList.toggle("hide", view !== "assessment");
  $("#assessmentTopbar").classList.toggle("hide", view !== "assessment");
  $$(".portal-nav [data-view-link]").forEach(link => {
    if (link.dataset.viewLink === view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "track") $("#trackRef").focus({ preventScroll: true });
}

$$("[data-view-link]").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  setView(link.dataset.viewLink);
}));

$("#signs").innerHTML = SIGNS.map(([k, t, d]) => `
  <label class="chk">
    <input type="checkbox" name="sign" value="${k}">
    <span class="chk-body"><b>${t}</b><small>${d}</small></span>
  </label>
`).join("");

$$(".seg").forEach(g => g.addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  [...g.children].forEach(x => x.setAttribute("aria-pressed", x === b));
  st[g.dataset.g] = b.textContent;
  if (!$("#B").classList.contains("hide")) render();
}));

const signs = () => $$("input[name=sign]:checked").map(i => i.value);
const hist = () => $$("input[name=uv]:checked").map(i => i.value);

function triage() {
  const s = signs(), n = s.length, red = s.includes("evo") || s.includes("sym");
  if ((red && n > 2) || n >= 4) return "urgent";
  if (n >= 1) return "mod";
  return "low";
}

const TIERS = {
  urgent: {
    cls: "t-urgent",
    tag: "Urgent Priority — Expedited Review",
    h: "Specialist review recommended within 3–5 days",
    p: "Multiple reported features—including recent change or surface symptoms—warrant prompt clinical assessment.",
    spec: "Surgical Oncologist / Dermato-Oncologist",
    why: "Combination of evolving morphology and symptoms is routed directly to a lesion specialist for diagnostic workup."
  },
  mod: {
    cls: "t-mod",
    tag: "Moderate Priority — Standard Soon",
    h: "Schedule a dermatology review within 2–3 weeks",
    p: "One or more reported features should be examined via dermoscopy, though no acute red-flag cluster is present.",
    spec: "Board-Certified Dermatologist",
    why: "Standard specialist evaluation and dermoscopic examination to determine whether biopsy or monitoring is indicated."
  },
  low: {
    cls: "t-low",
    tag: "Routine Priority — Baseline Check",
    h: "Routine dermatology appointment is appropriate",
    p: "No high-risk ABCDE criteria were selected. A baseline check is still worthwhile, or sooner if the lesion changes.",
    spec: "Board-Certified Dermatologist",
    why: "Baseline skin examination and documentation of the lesion for future comparison."
  }
};

function questions() {
  const s = signs(), h = hist(), q = [];
  if (s.includes("sym")) q.push("Has the bleeding or crusting occurred spontaneously without rubbing or trauma?");
  if (s.includes("evo")) q.push("What specific change did you notice first (width, height, or color), and over what timeframe?");
  if ($("#area").value === "Nailbed") q.push("Was there prior trauma to this nail, and has pigment spread to the surrounding cuticle/fold?");
  if (s.includes("diam")) q.push("Approximate diameter in millimeters today (if measured against a ruler or coin)?");
  if (s.includes("color")) q.push("Which colors are visible within the lesion?");
  if (s.includes("asym")) q.push("Has the outline of the spot become less distinct or more uneven recently?");
  if (h.some(x => x.startsWith("Personal"))) q.push("Details of prior skin cancer (self or family) or previous biopsies:");
  q.push(
    "Do you have photographs of this body area from more than 6 months ago for comparison?",
    "Does this spot look noticeably different from all other moles on your skin ('ugly duckling' sign)?",
    "Have you applied any topical treatments or steroid creams to this area?"
  );
  return q.slice(0, 3);
}

let ref = "";

function buildBrief() {
  const s = signs(), h = hist(), t = TIERS[triage()];
  const ans = $$("#qs input").map((i, x) =>
    `  ${x + 1}. ${i.dataset.q}\n     > ${i.value.trim() || "[Not yet answered]"}`
  ).join("\n");

  $("#brief").textContent =
`DATE       : ${new Date().toISOString().slice(0, 10)}
PATIENT    : ${$("#age").value}y / ${st.sex}
SITE       : ${$("#area").value}
DURATION   : ${st.dur}
TRIAGE     : ${t.tag}
ASSIGNED   : ${t.spec}

ABCDE / CLINICAL FEATURES (${s.length}/5)
${s.length ? s.map(k => "  * " + LABEL[k]).join("\n") : "  * None reported"}

BACKGROUND RISK
${h.length ? h.map(x => "  * " + x).join("\n") : "  * None reported"}

SUPPLEMENTARY PATIENT ANSWERS
${ans}`;
}

function render() {
  const k = triage(), t = TIERS[k];
  $("#ref-lbl").textContent = ref || "Not submitted";
  $("#tier").className = "banner " + t.cls;
  $("#tier").innerHTML = `<div class="banner-top">${t.tag}</div><h2>${t.h}</h2><p>${t.p}</p>`;
  $("#spec").textContent = t.spec;
  $("#why").textContent = t.why;

  const prevAnswers = {};
  $$("#qs input").forEach(i => { prevAnswers[i.dataset.q] = i.value; });

  $("#qs").innerHTML = questions().map((q, i) => {
    const safeQ = q.replace(/"/g, "&quot;");
    const val = (prevAnswers[q] || "").replace(/"/g, "&quot;");
    return `
      <div class="q-item">
        <label for="q${i}">${q}</label>
        <input type="text" id="q${i}" data-q="${safeQ}" value="${val}" placeholder="Add short note for doctor...">
      </div>
    `;
  }).join("");

  $$("#qs input").forEach(i => i.addEventListener("input", buildBrief));
  buildBrief();
}

function show(b) {
  $("#idle-panel").classList.toggle("hide", b);
  $("#B").classList.toggle("hide", !b);
  $("#s1").className = b ? "done" : "on";
  $("#s2").className = b ? "on" : "";
  $("#s3").className = "";
}

// Live sync if user edits left-hand form while right-hand triage panel is open
["#age", "#area"].forEach(sel => $(sel).addEventListener("input", () => {
  if (!$("#B").classList.contains("hide")) render();
}));
$$("input[name=sign], input[name=uv]").forEach(chk => chk.addEventListener("change", () => {
  if (!$("#B").classList.contains("hide")) render();
}));

$("#go").addEventListener("click", () => {
  const miss = [];
  const a = +$("#age").value;
  if (!(a > 0 && a < 121)) miss.push("age");
  if (!st.sex) miss.push("biological sex");
  if (!$("#area").value) miss.push("body area");
  if (!st.dur) miss.push("duration");
  if (miss.length) {
    $("#err").textContent = "Please complete required fields: " + miss.join(", ") + ".";
    return;
  }
  $("#err").textContent = "";
  render();
  show(true);
});

$("#edit").addEventListener("click", () => show(false));

let referralSubmitted = false;

$("#next").addEventListener("click", async () => {
  if (referralSubmitted) return;
  const payload = {
    age: +$("#age").value,
    sex: st.sex,
    area: $("#area").value,
    duration: st.dur,
    signs: signs(),
    history: hist(),
    answers: $$("#qs input").map(input => ({ q: input.dataset.q, a: input.value.trim() }))
  };
  const button = $("#next");
  button.disabled = true;
  button.textContent = "Submitting assessment...";
  $("#submitError").textContent = "";
  $("#submitErrorStandalone").textContent = "";
  try {
    const response = await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Server error");
    if (!/^REF-\d{6}$/.test(data.ref || "") || typeof data.accessCode !== "string") {
      throw new Error("The server returned an incomplete referral confirmation.");
    }
    ref = data.ref;
    accessCode = data.accessCode;
    referralSubmitted = true;
    $("#ref-lbl").textContent = ref;
    $("#confirmationRef").textContent = ref;
    $("#confirmationCode").textContent = accessCode;
    $("#confirmation").classList.remove("hide");
    $("#confirmationConsultation").classList.remove("hide");
    $("#s2").className = "done";
    $("#s3").className = "on";
    loadConsultation(ref, accessCode, "confirmation");
  } catch (error) {
    $("#submitErrorStandalone").textContent = "Could not save referral: " + error.message;
  } finally {
    button.disabled = referralSubmitted;
    button.textContent = referralSubmitted ? "Assessment submitted" : "Proceed to Video Consultation →";
  }
});

function statusLabel(status) {
  return ({ waiting: "Waiting", in_consult: "In consultation", completed: "Completed" })[status] || "Status unavailable";
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function renderProgress(status) {
  const steps = [$("#progressWaiting"), $("#progressConsult"), $("#progressCompleted")];
  const active = ({ waiting: 0, in_consult: 1, completed: 2 })[status];
  steps.forEach((step, index) => {
    step.classList.toggle("complete", Number.isInteger(active) && index < active);
    step.classList.toggle("current", index === active);
  });
}

function showConsultation(data, prefix) {
  const targets = prefix === "track" ? {
    section: "#consultationDetails", status: "#consultStatus", specialist: "#consultSpecialist",
    instructions: "#consultInstructions", join: "#trackJoin", copy: "#trackCopy"
  } : {
    section: "#confirmationConsultation", status: "#confirmationConsultStatus", specialist: "#confirmationSpecialist",
    instructions: "#confirmationInstructions", join: "#confirmationJoin", copy: "#confirmationCopyLink"
  };
  $(targets.status).textContent = statusLabel(data.status);
  $(targets.specialist).textContent = data.specialist;
  $(targets.instructions).textContent = data.appointmentInstructions;
  const validRoom = typeof data.roomUrl === "string" && /^https:\/\/meet\.jit\.si\/[A-Za-z0-9_-]+$/.test(data.roomUrl);
  roomUrl = validRoom ? data.roomUrl : "";
  $(targets.join).classList.toggle("hide", !validRoom);
  $(targets.copy).classList.toggle("hide", !validRoom);
  if (validRoom) $(targets.join).href = roomUrl;
  $(targets.section).classList.remove("hide");
}

async function loadConsultation(reference, code, prefix) {
  const errorTarget = prefix === "track" ? $("#consultError") : $("#submitError");
  if (errorTarget) errorTarget.textContent = "";
  try {
    const response = await fetch(`/api/referrals/${encodeURIComponent(reference)}/consultation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode: code })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not verify access");
    showConsultation(data, prefix);
  } catch (error) {
    if (errorTarget) errorTarget.textContent = "Consultation details could not be loaded: " + error.message;
  }
}

async function copyValue(value, button, defaultText) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = "Copied";
    window.setTimeout(() => { button.textContent = defaultText; }, 1800);
  } catch {
    window.prompt("Copy this value:", value);
  }
}

$("#trackForm").addEventListener("submit", async event => {
  event.preventDefault();
  const reference = $("#trackRef").value.trim().toUpperCase();
  const button = $("#trackButton");
  $("#trackError").textContent = "";
  $("#trackResult").classList.add("hide");
  $("#consultationDetails").classList.add("hide");
  $("#verifyError").textContent = "";
  $("#accessCode").value = "";
  if (!/^REF-\d{6}$/.test(reference)) {
    $("#trackError").textContent = "Enter a referral reference in the format REF-123456.";
    return;
  }
  button.disabled = true;
  button.textContent = "Checking...";
  try {
    const response = await fetch(`/api/referrals/${encodeURIComponent(reference)}/status`);
    const data = await response.json();
    if (!response.ok) throw new Error(response.status === 404 ? "We couldn't find that referral. Check the reference and try again." : data.error || "Unable to check referral");
    $("#trackResultRef").textContent = data.ref;
    $("#trackStatus").textContent = statusLabel(data.status);
    $("#trackStatus").className = "status-pill status-" + data.status;
    $("#trackDate").textContent = formatDate(data.createdAt);
    $("#trackDate").dateTime = data.createdAt;
    $("#trackNextStep").textContent = ({
      waiting: "Your referral is waiting for clinical review. Keep your reference and access code private.",
      in_consult: "Your referral is in consultation. Use your access code below for the consultation information.",
      completed: "This referral is marked complete. Contact your care team if you have questions about follow-up."
    })[data.status] || "Contact your care team for next steps.";
    renderProgress(data.status);
    $("#verifyForm").dataset.ref = data.ref;
    $("#trackResult").classList.remove("hide");
  } catch (error) {
    $("#trackError").textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Track referral";
  }
});

$("#verifyForm").addEventListener("submit", async event => {
  event.preventDefault();
  const code = $("#accessCode").value.trim();
  const reference = event.currentTarget.dataset.ref;
  $("#verifyError").textContent = "";
  $("#consultError").textContent = "";
  $("#consultationDetails").classList.add("hide");
  if (!reference || code.length !== 43) {
    $("#verifyError").textContent = "Enter the patient access code from your confirmation.";
    return;
  }
  const button = $("#verifyButton");
  button.disabled = true;
  button.textContent = "Verifying...";
  await loadConsultation(reference, code, "track");
  if (!$("#consultationDetails").classList.contains("hide")) $("#accessCode").value = "";
  else $("#verifyError").textContent = $("#consultError").textContent;
  button.disabled = false;
  button.textContent = "Verify access";
});

$("#trackRef").addEventListener("input", () => {
  $("#trackError").textContent = "";
  $("#trackResult").classList.add("hide");
});

$("#copyReference").addEventListener("click", event => copyValue(ref, event.currentTarget, "Copy"));
$("#copyAccessCode").addEventListener("click", event => copyValue(accessCode, event.currentTarget, "Copy"));
$("#trackCopy").addEventListener("click", event => copyValue(roomUrl, event.currentTarget, "Copy consultation link"));
$("#confirmationCopyLink").addEventListener("click", event => copyValue(roomUrl, event.currentTarget, "Copy consultation link"));

setView("home");
