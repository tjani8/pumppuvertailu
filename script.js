let rawData = [];
let allPumps = [];
let pumpMetadata = {};
const newPumpDays = 120;
let visibleComparisons = 2;
const maxComparisons = 6;

// const csvUrl = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2eKLglTXdwv5Bk61gSEEmupN1EoJ5WQ8Dls3XAtc0fnFkgi2ITXJJFDUadwKxEZ2EO6Bj-X_6xeY5/pub?output=csv";

const comparisonColors = [
  "#60a5fa",
  "#fb923c",
  "#34d399",
  "#a78bfa",
  "#f87171",
  "#facc15"
];

const theme = {

  paperBg: "#18251f",
  plotBg: "#18251f",

  gridMajor: "#486357",
  gridMinor: "#30443b",

  text: "#ffffff",

};

document.getElementById("shareButton")
  .addEventListener("click", copyShareLink);

function copyShareLink() {

  navigator.clipboard.writeText(window.location.href);

  const button = document.getElementById("shareButton");

  const originalText = button.textContent;

  button.textContent = "Linkki kopioitu ✓";

  setTimeout(() => {
    button.textContent = originalText;
  }, 2000);
}


// Load metadata first so the initial selection list and shared URLs use the same data.
fetch("pumps.json")
  .then(response => {
    if (!response.ok) throw new Error("pumps.json: HTTP " + response.status);
    return response.json();
  })
  .then(data => { pumpMetadata = data; })
  .catch(error => { console.warn("Pump metadata unavailable; using CSV notes:", error); })
  .finally(() => {
Papa.parse("data.csv", {
// Papa.parse(csvUrl, {
  download: true,
  header: true,
  complete: function(results) {

	rawData = results.data.map(row => ({
	  pumppu: row["Pumppu"],
	  vesi: Number(row["Vesi"]),
	  ulko: Number(row["Ulko"]),
	  teho: parseFloat(String(row["Teho"]).replace(",", ".")),
	  cop: parseFloat(String(row["COP"]).replace(",", ".")),
	  huomautus: row["Huomautus"]
	})).filter(r => !isNaN(r.ulko));
	
	// console.log(rawData);
	
    initControls();
	updateInfoCard();
  }
});
  });

function getPumpMetadata(pump) {
  return pumpMetadata[pump] || {};
}

function isNewPump(pump) {
  const added = getPumpMetadata(pump).added;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(added || "")) return false;
  const addedTime = Date.parse(added + "T00:00:00Z");
  if (!Number.isFinite(addedTime)) return false;
  // Compare local calendar dates, not elapsed time since UTC midnight.
  const now = new Date();
  const today = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const ageDays = (today - addedTime) / 86400000;
  return ageDays >= 0 && ageDays < newPumpDays;
}

function populatePumpOptions(select, pumps) {
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "Ei valintaa";
  select.appendChild(empty);

  const newPumps = pumps.filter(isNewPump);
  const otherPumps = pumps.filter(pump => !isNewPump(pump));
  for (const [title, items] of [["Uudet pumput", newPumps], ["Muut pumput", otherPumps]]) {
    if (!items.length) continue;
    const group = document.createElement("optgroup");
    group.label = title;
    for (const pump of items) {
      const option = document.createElement("option");
      option.value = pump;
      option.textContent = title === "Uudet pumput" ? "🟢 " + pump : pump;
      group.appendChild(option);
    }
    select.appendChild(group);
  }
}

function safeHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function addSourceLink(container, label, url) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  container.appendChild(link);
}

function trackPumpSelection(pump) {
  if (!pump || typeof window.goatcounter?.count !== "function") return;
  // Only deliberate select changes count: defaults and URL restores are excluded.
  window.goatcounter.count({
    path: "pump/" + encodeURIComponent(pump),
    title: pump,
    event: true
  });
}

function initControls() {
  const controls = document.getElementById("comparisonControls");

  controls.innerHTML = "";
  
  allPumps = [...new Set(rawData.map(r => r.pumppu))]
    .filter(Boolean)
    .sort();

  const pumps = allPumps;

  for (let i = 0; i < 6; i++) {
    const row = document.createElement("div");
	row.id = `comparisonRow${i}`;
    row.className = "control-card comparison-row";
	row.style.display = i < visibleComparisons ? "flex" : "none";
	row.style.borderLeft = `6px solid ${comparisonColors[i]}`;

    const label = document.createElement("label");
    label.textContent = `Pumppu ${i + 1}`;
	
	const filterWrapper = document.createElement("div");
	filterWrapper.className = "filter-wrapper";

	const filterInput = document.createElement("input");
	filterInput.id = `pumpFilter${i}`;
	filterInput.className = "pump-filter";
	filterInput.placeholder = "Suodata pumppuja...";

	const clearButton = document.createElement("span");
	clearButton.className = "clear-filter";
	clearButton.innerHTML = "×";

	filterWrapper.appendChild(filterInput);
	filterWrapper.appendChild(clearButton);

    const pumpSelect = document.createElement("select");
    pumpSelect.id = `pumpSelect${i}`;
    pumpSelect.className = "pump-select";

    populatePumpOptions(pumpSelect, pumps);

    const waterSelect = document.createElement("select");
    waterSelect.id = `waterSelect${i}`;
    waterSelect.className = "water-select";
	
	const noteDiv = document.createElement("div");
	noteDiv.id = `note${i}`;
	noteDiv.className = "note";
	noteDiv.textContent = "";

    row.appendChild(label);
	row.appendChild(filterWrapper);
    row.appendChild(pumpSelect);
    row.appendChild(waterSelect);
	row.appendChild(noteDiv);

    controls.appendChild(row);
	
	filterInput.addEventListener("input", () => {
	  refreshPumpOptions(i);
	});
	
	clearButton.addEventListener("click", () => {
	  filterInput.value = "";
	  refreshPumpOptions(i);
	});

    pumpSelect.addEventListener("change", () => {
      updateWaterOptions(i);
      updateCharts();
      trackPumpSelection(pumpSelect.value);
    });

    waterSelect.addEventListener("change", () => {
	  updateNote(i);
	  updateCharts();
	});
  }

  if (window.location.search) {
	updateVisibleComparisonsFromUrl();
	applySelectionsFromUrl();
  } else {
	const defaults = [
	  "WH-MXC12J9E8",
	  "PW050-DKZLRS-E/S, 1/3-v, MAX",
	];

	defaults.forEach((search, index) => {
	  const pumpSelect = document.getElementById(`pumpSelect${index}`);
	  if (!pumpSelect) return;

	  const match = [...pumpSelect.options].find(option =>
			option.value.includes(search)
		  );

	  if (match) {
		pumpSelect.value = match.value;
		updateWaterOptions(index);
	  }
	});
  }
  
  document.getElementById("addComparisonButton")
  .addEventListener("click", () => {

    if (visibleComparisons < maxComparisons) {

      const row =
        document.getElementById(
          `comparisonRow${visibleComparisons}`
        );

      row.style.display = "flex";

      visibleComparisons++;

      if (visibleComparisons >= maxComparisons) {
        document.getElementById(
          "addComparisonButton"
        ).style.display = "none";
      }
    }
	updateCharts();
  });
  
  updateCharts();
}

function refreshPumpOptions(index) {
  const filterInput = document.getElementById(`pumpFilter${index}`);
  const pumpSelect = document.getElementById(`pumpSelect${index}`);

  const filterText = filterInput.value.toLowerCase().trim();
  const previousPump = pumpSelect.value;

  const filteredPumps = allPumps.filter(pump =>
    pump.toLowerCase().includes(filterText)
  );

  populatePumpOptions(pumpSelect, filteredPumps);

  if (filteredPumps.includes(previousPump)) {
    pumpSelect.value = previousPump;
  } else {
    pumpSelect.value = "";
  }

  updateWaterOptions(index);
  updateCharts();
}

function updateWaterOptions(index) {
  const pumpSelect = document.getElementById(`pumpSelect${index}`);
  const waterSelect = document.getElementById(`waterSelect${index}`);

  const selectedPump = pumpSelect.value;
  const previousWater = waterSelect.value;

  waterSelect.innerHTML = "";

  if (!selectedPump) {
	const option = document.createElement("option");
	option.value = "";
	option.textContent = "-";
	waterSelect.appendChild(option);
	updateNote(index);
	return;
  }

  const waters = [...new Set(
    rawData
      .filter(r => r.pumppu === selectedPump)
      .map(r => r.vesi)
  )].filter(Boolean).sort();

  waters.forEach(water => {
    const option = document.createElement("option");
    option.value = water;
    option.textContent = `${water} °C`;
    waterSelect.appendChild(option);
  });

  if (waters.includes(previousWater)) {
    waterSelect.value = previousWater;
  } else if (waters.includes(35)) {
	  waterSelect.value = 35;
  } else if (waters.length > 0) {
    waterSelect.value = waters[0];
  }
  updateNote(index);
}

function updateNote(index) {
  const pump = document.getElementById(`pumpSelect${index}`).value;
  const water = Number(document.getElementById(`waterSelect${index}`).value);
  const noteDiv = document.getElementById(`note${index}`);
  noteDiv.replaceChildren();
  if (!pump) return;

  const meta = getPumpMetadata(pump);
  // Old CSV notes remain a fallback while metadata is being maintained.
  const legacyNotes = [...new Set(
    rawData.filter(r => r.pumppu === pump && r.vesi === water)
      .map(r => r.huomautus).filter(Boolean)
  )];
  const note = typeof meta.note === "string" ? meta.note.trim() : "";
  const displayedNote = note || legacyNotes.join(" / ");

  if (displayedNote) {
    const line = document.createElement("div");
    line.textContent = "Huom: " + displayedNote;
    noteDiv.appendChild(line);
  }

  if (typeof meta.added === "string" && /^\d{4}-\d{2}-\d{2}$/.test(meta.added)) {
    const [year, month, day] = meta.added.split("-");
    const line = document.createElement("div");
    line.textContent = `Lisätty vertailuun: ${day}.${month}.${year}`;
    noteDiv.appendChild(line);
  }

  if (Array.isArray(meta.sources)) {
    for (const source of meta.sources) {
      const line = document.createElement("div");
      line.className = "pump-source";
      const sourceUrl = safeHttpUrl(source.url);
      if (sourceUrl || source.title) {
        line.appendChild(document.createTextNode("Lähde: "));
        if (sourceUrl) addSourceLink(line, source.title || "Alkuperäinen lähde", sourceUrl);
        else {
          const title = document.createElement("span");
          title.textContent = source.title;
          line.appendChild(title);
        }
      }
      if (source.filename) {
        if (line.hasChildNodes()) line.appendChild(document.createTextNode(" — "));
        addSourceLink(line, "tai kokeile etsiä sitä Googlesta", "https://www.google.com/search?q=" +
          encodeURIComponent('"' + source.filename + '"'));
      }
      if (line.hasChildNodes()) noteDiv.appendChild(line);
    }
  }
}

function applySelectionsFromUrl() {
  const params = new URLSearchParams(window.location.search);

  for (let i = 0; i < 6; i++) {
    const pump = params.get(`p${i + 1}`);
    const water = params.get(`w${i + 1}`);

    if (!pump) continue;

    const pumpSelect = document.getElementById(`pumpSelect${i}`);
    const waterSelect = document.getElementById(`waterSelect${i}`);

    pumpSelect.value = pump;
    updateWaterOptions(i);

    if (water) {
      waterSelect.value = water;
	  updateNote(i);
    }
  }
}

function updateUrlFromSelections() {
  const params = new URLSearchParams();

  for (let i = 0; i < 6; i++) {
    const pump = document.getElementById(`pumpSelect${i}`).value;
    const water = document.getElementById(`waterSelect${i}`).value;

    if (pump && water) {
      params.set(`p${i + 1}`, pump);
      params.set(`w${i + 1}`, water);
    }
  }

  const query = params.toString();
  const newUrl = query
	? `${window.location.pathname}?${query}`
	: window.location.pathname;

  window.history.replaceState({}, "", newUrl);
}

function updateCharts() {
  const selections = [];

  for (let i = 0; i < 6; i++) {
    const pump = document.getElementById(`pumpSelect${i}`).value;
	const water = Number(document.getElementById(`waterSelect${i}`).value);

	if (pump && !isNaN(water)) {
	  selections.push({
		pump,
		water,
		color: comparisonColors[i],
		index: i
	  });
	}
  }

  drawPowerChart(selections);
  drawCopChart(selections);
  drawCustomLegend(selections);
  updateUrlFromSelections();
}

function drawCopChart(selections) {

  const traces = selections.map(selection => {

    const pumpData = rawData
      .filter(d =>
        d.pumppu === selection.pump &&
        d.vesi === selection.water &&
        !isNaN(d.cop)
      )
      .sort((a, b) => a.ulko - b.ulko);

    return {
      x: pumpData.map(d => d.ulko),
      y: pumpData.map(d => d.cop),
	  customdata: pumpData.map(d => [d.teho]),

      mode: "lines+markers",

      name: `${selection.pump} / ${selection.water} °C`,

      hovertemplate:
        "<b>%{fullData.name}</b><br>" +
        "Ulko: %{x}°C<br>" +
        "COP: %{y:.2f}<br>" +
		"Teho: %{customdata[0]:.2f} kW<extra></extra>",

      line: {
        shape: "spline",
        smoothing: 0.6,
        width: 4,
		color: selection.color
      },

      marker: {
        size: 8,
		color: selection.color
      }
    };
  });

  Plotly.newPlot("copChart", traces, {	

    dragmode: false,
	showlegend: false,

    title: "COP",

    paper_bgcolor: theme.paperBg,
	plot_bgcolor: theme.plotBg,

    font: {
	  color: theme.text
	},

    legend: {
	  orientation: "h",
	  x: 0,
	  y: -0.25
	},
		
	margin: getChartMargin(),

    xaxis: {
      title: "Ulkolämpötila °C",
      gridcolor: theme.gridMajor,
	  zeroline: false,
	  dtick: 5,
	  // minor: {
  	    // dtick: 1,
		// gridcolor: theme.gridMinor,
		// showgrid: true
	  // }
    },

    yaxis: {
      title: "COP",
      gridcolor: theme.gridMajor,
	  dtick: 1,
	  minor: {
	    dtick: 0.5,
		gridcolor: theme.gridMinor,
		showgrid: true
	  }
    }

  }, {
    responsive: true,
    displayModeBar: false,
    scrollZoom: false,
    doubleClick: false
  });
    
}

function drawPowerChart(selections) {

  const traces = selections.map(selection => {

    const pumpData = rawData
      .filter(d =>
        d.pumppu === selection.pump &&
        d.vesi === selection.water &&
        !isNaN(d.teho)
      )
      .sort((a, b) => a.ulko - b.ulko);

    return {
      x: pumpData.map(d => d.ulko),
      y: pumpData.map(d => d.teho),
	  customdata: pumpData.map(d => [d.cop]),

      mode: "lines+markers",

      name: `${selection.pump} / ${selection.water} °C`,

      hovertemplate:
        "<b>%{fullData.name}</b><br>" +
        "Ulko: %{x}°C<br>" +
        "Teho: %{y:.2f} kW<br>" +
		"COP: %{customdata[0]:.2f}<extra></extra>",

      line: {
        shape: "spline",
        smoothing: 0.6,
        width: 4,
		color: selection.color
      },

      marker: {
        size: 8,
		color: selection.color
      }, 
    };
  });

  Plotly.newPlot("powerChart", traces, {

    dragmode: false,
	showlegend: false,

    title: "Teho",

    paper_bgcolor: theme.paperBg,
	plot_bgcolor: theme.plotBg,

    font: {
  	  color: theme.text
	},

    legend: {
	  orientation: "h",
	  x: 0,
	  y: -0.25
	},
		
	margin: getChartMargin(),

    xaxis: {
      title: "Ulkolämpötila °C",
      gridcolor: theme.gridMajor,
	  zeroline: false,
	  dtick: 5,
	  // minor: {
  	    // dtick: 1,
		// gridcolor: theme.gridMinor,
		// showgrid: true
	  // }
    },

    yaxis: {
      title: "Teho kW",
      gridcolor: theme.gridMajor,
	  dtick: 2,
	  minor: {
	    dtick: 1,
		gridcolor: theme.gridMinor,
		showgrid: true
	  }
    }

  }, {
    responsive: true,
    displayModeBar: false,
    scrollZoom: false,
    doubleClick: false
  });
  
}


function drawCustomLegend(selections) {
  const legend = document.getElementById("customLegend");
  legend.innerHTML = "";

  selections.forEach((selection, index) => {
    const item = document.createElement("div");
    item.className = "legend-item";
    item.textContent = `${selection.pump} / ${selection.water} °C`;
    item.style.borderLeft = `6px solid ${selection.color}`;

    item.addEventListener("mouseenter", () => {
      highlightTrace(index);
    });

    item.addEventListener("mouseleave", () => {
      resetTraceHighlight();
    });

    legend.appendChild(item);
  });
}

function highlightTrace(index) {
  ["copChart", "powerChart"].forEach(chartId => {
    const chart = document.getElementById(chartId);
    const traceCount = chart.data.length;

    Plotly.restyle(chart, {
      opacity: Array.from({ length: traceCount }, (_, i) => i === index ? 1 : 0.25),
      "line.width": Array.from({ length: traceCount }, (_, i) => i === index ? 6 : 3)
    });
  });
}

function resetTraceHighlight() {
  ["copChart", "powerChart"].forEach(chartId => {
    const chart = document.getElementById(chartId);
    const traceCount = chart.data.length;

    Plotly.restyle(chart, {
      opacity: Array(traceCount).fill(1),
      "line.width": Array(traceCount).fill(4)
    });
  });
}

function getChartMargin() {
  if (window.innerWidth < 700) {
    return {
      l: 25,
      r: 10,
      t: 60,
      b: 80
    };
  }

  return {
    l: 70,
    r: 30,
    t: 70,
    b: 80
  };
}


function updateVisibleComparisonsFromUrl() {
  const params = new URLSearchParams(window.location.search);

  let highestUsedIndex = 0;

  for (let i = 0; i < maxComparisons; i++) {
    const pump = params.get(`p${i + 1}`);
    const water = params.get(`w${i + 1}`);

    if (pump || water) {
      highestUsedIndex = i + 1;
    }
  }

  visibleComparisons = Math.max(2, highestUsedIndex);

  for (let i = 0; i < maxComparisons; i++) {
    const row = document.getElementById(`comparisonRow${i}`);

    if (row) {
      row.style.display = i < visibleComparisons ? "flex" : "none";
    }
  }

  const button = document.getElementById("addComparisonButton");

  if (button) {
    button.style.display =
      visibleComparisons >= maxComparisons ? "none" : "inline-block";
  }
}


function updateInfoCard() {
  const infoCard = document.getElementById("infoCard");

  const curveCount = new Set(
    rawData.map(r => r.pumppu).filter(Boolean)
  ).size;
  
  const pumpCount = new Set(
    rawData.map(row =>
        row.pumppu
            .replace(/\s*(MIN|MAX|NORM)$/i, "")
            .trim()
    )
  ).size;

  const pointCount = rawData.filter(r =>
    !isNaN(r.ulko) &&
    (!isNaN(r.cop) || !isNaN(r.teho))
  ).length;

  infoCard.innerHTML = `
	<p>
	  Päivitetty <strong>14.11.2026</strong>
    <p>
      Tietokannassa:<br>
      <strong>${pumpCount}</strong> pumppua<br>
	  <strong>${curveCount}</strong> käyräparia<br>
      <strong>${pointCount}</strong> datapistettä
    </p>

    <p>
      Arvot perustuvat valmistajien ilmoittamiin tietoihin, esitteisiin,
      teknisiin taulukoihin ja muuhun saatavilla olevaan aineistoon.
      Tiedot voivat sisältää virheitä, puutteita tai eri mittaustapojen
      aiheuttamia eroja.
    </p>

    <p>
      Vertailu on tarkoitettu suuntaa-antavaksi eikä sitä tule käyttää
      ainoana perusteena laitevalinnalle.
    </p>
  `;
}