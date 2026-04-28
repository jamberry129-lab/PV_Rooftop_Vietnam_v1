// ── CONFIG ──────────────────────────────────────────────────
const COLORS = {
  primary: '#1a73e8', primaryLight: 'rgba(26,115,232,0.15)',
  accent: '#f4a623',
  industrial: '#1a73e8', commercial: '#f4a623',
  administrative: '#34a853', household: '#ea4335',
  regions: ['#1a73e8','#ea4335','#34a853','#f4a623','#9c27b0'],
};

const REGION_LABELS = {
  EVNNPC: 'Northern (EVNNPC)', EVNSPC: 'Southern (EVNSPC)',
  EVNCPC: 'Central (EVNCPC)', EVNHANOI: 'Hanoi (EVNHANOI)', EVNHCMC: 'HCMC (EVNHCMC)',
};

const METRIC_PALETTES = {
  capacity:   ['#feedde','#fdbe85','#fd8d3c','#e6550d','#a63603'],
  systems:    ['#feedde','#fdbe85','#fd8d3c','#e6550d','#a63603'],
  generation: ['#feedde','#fdbe85','#fd8d3c','#e6550d','#a63603'],
  ghi:        ['#ffffb2','#fecc5c','#fd8d3c','#f03b20','#bd0026'],
  population: ['#edf8fb','#b2e2e2','#66c2a4','#2ca25f','#006d2c'],
  potential:  ['#f7fbff','#c6dbef','#6baed6','#2171b5','#084594'],
};

const METRIC_LABELS = {
  capacity: 'Công suất (MWp)', systems: 'Số hệ thống',
  generation: 'Sản lượng (MWh)', ghi: 'GHI (kWh/m²/năm)',
  population: 'Dân số (nghìn)', potential: 'Tiềm năng LT (GWh/năm)',
};

// ── STATE ────────────────────────────────────────────────────
let monthlySummary = [], customerTypeData = [], provinceData = {}, geoJsonData = null;
let charts = {}, map = null, geoLayer = null;
let currentMapMetric = 'capacity', currentMonth = '';

// ── FORMATTERS ───────────────────────────────────────────────
const fmtNum = n => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 0 });
const fmtDec = (n, d=1) => n == null ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

// ── LOAD DATA ────────────────────────────────────────────────
async function loadData() {
  const [sumRes, custRes, provRes, geoRes] = await Promise.all([
    fetch('data/monthly_summary.json'),
    fetch('data/customer_type_data.json'),
    fetch('data/province_data.json'),
    fetch('data/vietnam_provinces.geojson'),
  ]);
  monthlySummary  = await sumRes.json();
  customerTypeData = await custRes.json();
  provinceData    = await provRes.json();
  geoJsonData     = await geoRes.json();
}

// ── MONTH SELECT ─────────────────────────────────────────────
function populateMonthSelect() {
  const sel = document.getElementById('monthSelect');
  monthlySummary.forEach((m, i) => {
    const opt = document.createElement('option');
    opt.value = m.month; opt.textContent = m.month;
    if (i === monthlySummary.length - 1) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => {
    currentMonth = sel.value;
    updateKPIs(); updateMap(); updateTopProvinces();
  });
  currentMonth = monthlySummary[monthlySummary.length - 1].month;
}

function populateQueryMonthSelects() {
  ['searchMonth','filterMonth'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    monthlySummary.forEach((m, i) => {
      const opt = document.createElement('option');
      opt.value = m.month; opt.textContent = m.month;
      if (i === monthlySummary.length - 1) opt.selected = true;
      sel.appendChild(opt);
    });
  });
}

// ── KPI CARDS ────────────────────────────────────────────────
function updateKPIs() {
  const idx = monthlySummary.findIndex(m => m.month === currentMonth);
  const cur = monthlySummary[idx];
  const prev = idx > 0 ? monthlySummary[idx-1] : null;
  document.getElementById('kpiSystems').textContent  = fmtNum(cur.total_systems);
  document.getElementById('kpiCapacity').textContent = fmtDec(cur.total_capacity_mwp) + ' MWp';
  document.getElementById('kpiMonthly').textContent  = fmtNum(cur.monthly_generation_mwh) + ' MWh';
  document.getElementById('kpiCumulative').textContent = fmtNum(cur.cumulative_generation_mwh) + ' MWh';
  if (prev) {
    setChange('kpiSystemsChange',  cur.total_systems - prev.total_systems, '+{v} this month');
    setChange('kpiCapacityChange', cur.total_capacity_mwp - prev.total_capacity_mwp, '+{v} MWp');
    setChange('kpiMonthlyChange',  cur.monthly_generation_mwh - prev.monthly_generation_mwh, '{v} MWh vs prev');
    setChange('kpiCumulativeChange', null, '');
  }
}

function setChange(id, val, template) {
  const el = document.getElementById(id);
  if (val == null || !template) { el.textContent = ''; return; }
  const fmt = val >= 0 ? '+'+fmtNum(Math.abs(val)) : '-'+fmtNum(Math.abs(val));
  el.textContent = template.replace('{v}', fmtNum(Math.abs(val))).replace('+{v}', fmt);
  el.className = 'kpi-change ' + (val >= 0 ? 'positive' : 'negative');
}

// ── CHARTS ───────────────────────────────────────────────────
function createCharts() {
  const months = monthlySummary.map(m => m.month);
  const dOpts = {
    responsive: true, maintainAspectRatio: true,
    plugins: { legend: { display: false }, tooltip: { backgroundColor:'rgba(0,0,0,0.8)', cornerRadius:8, padding:12 } },
    scales: {
      x: { grid:{ display:false }, ticks:{ font:{ size:11 } } },
      y: { grid:{ color:'#f0f0f0' }, ticks:{ font:{ size:11 } } },
    }
  };

  charts.capacity = new Chart(document.getElementById('chartCapacity'), {
    type:'line', data:{ labels:months, datasets:[{
      label:'Total Capacity (MWp)', data:monthlySummary.map(m=>m.total_capacity_mwp),
      borderColor:COLORS.primary, backgroundColor:COLORS.primaryLight,
      fill:true, tension:0.3, pointRadius:4, borderWidth:2.5,
    }]}, options:{...dOpts, scales:{...dOpts.scales, y:{...dOpts.scales.y, title:{display:true,text:'MWp'}}}}
  });

  charts.newSystems = new Chart(document.getElementById('chartNewSystems'), {
    type:'bar', data:{ labels:months.slice(1), datasets:[{
      label:'New Systems', data:monthlySummary.slice(1).map(m=>m.new_systems),
      backgroundColor:COLORS.primary, borderRadius:4, barPercentage:0.7,
    }]}, options:dOpts
  });

  charts.newCapacity = new Chart(document.getElementById('chartNewCapacity'), {
    type:'bar', data:{ labels:months.slice(1), datasets:[{
      label:'New Capacity (MWp)', data:monthlySummary.slice(1).map(m=>Math.round(m.new_capacity_kwp/1000*10)/10),
      backgroundColor:COLORS.accent, borderRadius:4, barPercentage:0.7,
    }]}, options:{...dOpts, scales:{...dOpts.scales, y:{...dOpts.scales.y, title:{display:true,text:'MWp'}}}}
  });

  charts.generation = new Chart(document.getElementById('chartGeneration'), {
    type:'bar', data:{ labels:months, datasets:[{
      label:'Monthly Generation (MWh)', data:monthlySummary.map(m=>m.monthly_generation_mwh),
      backgroundColor:COLORS.administrative, borderRadius:4, barPercentage:0.7,
    }]}, options:{...dOpts, scales:{...dOpts.scales, y:{...dOpts.scales.y, title:{display:true,text:'MWh'}}}}
  });

  createCustomerTypeChart('quantity');

  const regionCodes = ['EVNNPC','EVNSPC','EVNCPC','EVNHANOI','EVNHCMC'];
  charts.regions = new Chart(document.getElementById('chartRegions'), {
    type:'line',
    data:{ labels:months, datasets:regionCodes.map((code,i)=>({
      label:REGION_LABELS[code],
      data:monthlySummary.map(m=>{ const r=m.regions[code]; return r?Math.round(r.total_capacity_kwp/1000*10)/10:0; }),
      borderColor:COLORS.regions[i], backgroundColor:COLORS.regions[i]+'30',
      fill:true, tension:0.3, borderWidth:2, pointRadius:3,
    }))},
    options:{...dOpts, plugins:{...dOpts.plugins, legend:{display:true,position:'top',labels:{font:{size:12},usePointStyle:true}}},
      scales:{x:dOpts.scales.x, y:{...dOpts.scales.y, stacked:true, title:{display:true,text:'MWp'}}}}
  });
}

function createCustomerTypeChart(metric) {
  const months = customerTypeData.map(m=>m.month);
  const key = metric === 'quantity' ? 'quantity' : 'capacity_kwp';
  const datasets = [
    {label:'Industrial',     key:'industrial',    color:COLORS.industrial},
    {label:'Commercial',     key:'commercial',    color:COLORS.commercial},
    {label:'Administrative', key:'administrative',color:COLORS.administrative},
    {label:'Household',      key:'household',     color:COLORS.household},
  ].map(d=>({
    label:d.label, data:customerTypeData.map(m=>m[key][d.key]),
    backgroundColor:d.color, borderRadius:2, barPercentage:0.8,
  }));
  if (charts.customerType) charts.customerType.destroy();
  charts.customerType = new Chart(document.getElementById('chartCustomerType'), {
    type:'bar', data:{labels:months, datasets},
    options:{
      responsive:true, maintainAspectRatio:true,
      plugins:{legend:{display:true,position:'top',labels:{font:{size:12},usePointStyle:true}},
               tooltip:{backgroundColor:'rgba(0,0,0,0.8)',cornerRadius:8,padding:12}},
      scales:{
        x:{stacked:true,grid:{display:false},ticks:{font:{size:11}}},
        y:{stacked:true,grid:{color:'#f0f0f0'},ticks:{font:{size:11}},
           title:{display:true,text:metric==='quantity'?'Number of Systems':'Capacity (kWp)'}}
      }
    }
  });
}

window.switchCustomerMetric = function(metric, btn) {
  btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  createCustomerTypeChart(metric);
};

// ── MAP ──────────────────────────────────────────────────────
function getProvinceValue(geoName, month, metric) {
  const data = provinceData[geoName];
  if (!data) return 0;
  if (metric === 'ghi')        return data.solar ? data.solar.ghi_mean : 0;
  if (metric === 'population') return data.population ? data.population / 1000 : 0;
  if (metric === 'potential') {
    if (!data.solar) return 0;
    return (data.households||0) * 0.3 * 5 * (data.solar.pvout_mean||0) / 1000000;
  }
  if (!data.months || !data.months[month]) return 0;
  const m = data.months[month];
  if (metric === 'capacity')   return m.total_capacity_kwp / 1000;
  if (metric === 'systems')    return m.total_systems;
  if (metric === 'generation') return m.monthly_mwh;
  return 0;
}

function getColor(value, max, metric) {
  if (!max || value === 0) return '#f0f0f0';
  const colors = METRIC_PALETTES[metric] || METRIC_PALETTES.capacity;
  const idx = Math.min(Math.floor(value/max * colors.length), colors.length-1);
  return colors[idx];
}

function initMap() {
  map = L.map('map', { scrollWheelZoom:false }).setView([16.0,106.5], 5);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
    attribution:'&copy; <a href="https://carto.com/">CARTO</a>', maxZoom:12,
  }).addTo(map);
  updateMap();
}

function updateMap() {
  if (!geoJsonData || !map) return;
  if (geoLayer) map.removeLayer(geoLayer);

  let maxVal = 0;
  geoJsonData.features.forEach(f => {
    const val = getProvinceValue(f.properties.Name, currentMonth, currentMapMetric);
    if (val > maxVal) maxVal = val;
  });

  geoLayer = L.geoJSON(geoJsonData, {
    style: feature => {
      const val = getProvinceValue(feature.properties.Name, currentMonth, currentMapMetric);
      return {
        fillColor: getColor(val, maxVal, currentMapMetric),
        weight:1, opacity:0.8, color:'#999', fillOpacity:0.8,
      };
    },
    onEachFeature: (feature, layer) => {
      const geoName = feature.properties.Name;
      const data = provinceData[geoName];
      const monthData = data && data.months && data.months[currentMonth];
      const displayName = data ? (data.name_vi || geoName) : geoName;

      // Hover tooltip
      let tip = `<div class="province-tooltip"><strong>${displayName}</strong>`;
      if (currentMapMetric === 'ghi') {
        const s = data && data.solar;
        tip += s ? `<br>GHI: ${fmtDec(s.ghi_mean,0)} kWh/m²/năm<br>PVOUT: ${fmtDec(s.pvout_mean,0)} kWh/kWp/năm<br>Nhiệt độ TB: ${fmtDec(s.temp_mean,1)}°C` : '<br>Không có dữ liệu';
      } else if (currentMapMetric === 'population') {
        tip += data && data.population ? `<br>Dân số: ${fmtNum(data.population)} người<br>Hộ dân cư: ${fmtNum(data.households)} hộ` : '<br>Không có dữ liệu';
      } else if (currentMapMetric === 'potential') {
        const pot = data && data.solar && data.households ? ((data.households*0.3*5*data.solar.pvout_mean)/1000000).toFixed(1) : '—';
        tip += `<br>Tiềm năng LT: ${pot} GWh/năm`;
      } else if (monthData) {
        tip += `<br>Hệ thống: ${fmtNum(monthData.total_systems)}<br>Công suất: ${fmtDec(monthData.total_capacity_kwp/1000)} MWp<br>Sản lượng: ${fmtNum(monthData.monthly_mwh)} MWh`;
      } else { tip += '<br>Không có dữ liệu'; }
      tip += '</div>';
      layer.bindTooltip(tip, { sticky:true });

      layer.on('mouseover', function() { this.setStyle({ weight:2.5, color:'#1a73e8', fillOpacity:0.95 }); });
      layer.on('mouseout',  function() { geoLayer.resetStyle(this); });
      layer.on('click',     function(e) { showProvincePopup(geoName, data, monthData, e.latlng); });
    }
  }).addTo(map);
}

window.switchMapMetric = function(metric, btn) {
  currentMapMetric = metric;
  btn.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  updateMap();
  updateLegend();
  const isRTS = ['capacity','systems','generation'].includes(metric);
  const card = document.getElementById('topProvincesCard');
  if (card) card.style.display = isRTS ? '' : 'none';
  if (isRTS) updateTopProvinces();
};

function updateLegend() {
  const colors = METRIC_PALETTES[currentMapMetric] || METRIC_PALETTES.capacity;
  const bar = document.querySelector('.legend-bar');
  const lbl = document.querySelector('.legend-metric-label');
  if (bar) bar.innerHTML = colors.map(c=>`<span style="background:${c}"></span>`).join('');
  if (lbl) lbl.textContent = METRIC_LABELS[currentMapMetric] || '';
}

// ── POPUP APVI STYLE ─────────────────────────────────────────
window.showProvincePopup = function(geoName, data, monthData, latlng) {
  if (!data) return;
  const vi   = data.name_vi || geoName;
  const pop  = data.population ? fmtNum(data.population) : '—';
  const hh   = data.households ? fmtNum(data.households) : '—';
  const s    = data.solar || {};
  const ghi  = s.ghi_mean  ? fmtDec(s.ghi_mean, 0)  : '—';
  const pvout= s.pvout_mean ? fmtDec(s.pvout_mean,0) : '—';
  const temp = s.temp_mean  ? fmtDec(s.temp_mean, 1) : '—';
  const pot  = data.households && s.pvout_mean
    ? ((data.households*0.3*5*s.pvout_mean)/1000000).toFixed(1)+' GWh/năm' : '—';

  let rtsHtml = '<i style="color:#999">Không có dữ liệu tháng này</i>';
  if (monthData) {
    const bd  = monthData.breakdown || {};
    const ind = bd.industrial     || {};
    const com = bd.commercial     || {};
    const adm = bd.administrative || {};
    const hho = bd.household      || {};
    const indSys = (ind.small||0)+(ind.large||0);
    const comSys = (com.small||0)+(com.large||0);
    const admSys = (adm.small||0)+(adm.large||0);
    const indCap = ((ind.cap_small_kwp||0)+(ind.cap_large_kwp||0))/1000;
    const comCap = ((com.cap_small_kwp||0)+(com.cap_large_kwp||0))/1000;
    const admCap = ((adm.cap_small_kwp||0)+(adm.cap_large_kwp||0))/1000;
    const hhCap  = (hho.cap_kwp||0)/1000;
    const pen    = data.households ? ((monthData.total_systems/data.households)*100).toFixed(2)+'%' : '—';

    rtsHtml = `
      <div class="popup-kpi-grid">
        <div class="popup-kpi"><span class="pk-val">${fmtNum(monthData.total_systems)}</span><span class="pk-lbl">Tổng hệ thống</span></div>
        <div class="popup-kpi"><span class="pk-val">${fmtDec(monthData.total_capacity_kwp/1000)} MWp</span><span class="pk-lbl">Công suất</span></div>
        <div class="popup-kpi"><span class="pk-val">${fmtNum(monthData.monthly_mwh)} MWh</span><span class="pk-lbl">Sản lượng tháng</span></div>
        <div class="popup-kpi"><span class="pk-val">${pen}</span><span class="pk-lbl">Thâm nhập/hộ</span></div>
      </div>
      <table class="popup-breakdown">
        <thead><tr><th>Loại hình</th><th>Số HT</th><th>Công suất</th></tr></thead>
        <tbody>
          <tr class="pb-ind"><td>🏭 Công nghiệp</td><td>${fmtNum(indSys)} <small>(≤100: ${ind.small||0}, &gt;100: ${ind.large||0})</small></td><td>${fmtDec(indCap)} MWp</td></tr>
          <tr class="pb-com"><td>🏬 Thương mại</td><td>${fmtNum(comSys)} <small>(≤100: ${com.small||0}, &gt;100: ${com.large||0})</small></td><td>${fmtDec(comCap)} MWp</td></tr>
          <tr class="pb-adm"><td>🏛️ Hành chính</td><td>${fmtNum(admSys)} <small>(≤100: ${adm.small||0}, &gt;100: ${adm.large||0})</small></td><td>${fmtDec(admCap)} MWp</td></tr>
          <tr class="pb-hh"><td>🏠 Dân dụng</td><td>${fmtNum(hho.count||0)}</td><td>${fmtDec(hhCap)} MWp</td></tr>
        </tbody>
      </table>`;
  }

  const html = `
    <div class="apvi-popup">
      <div class="apvi-header">
        <span class="apvi-name">${vi}</span>
        <span class="apvi-month">${currentMonth}</span>
      </div>
      <div class="apvi-section">
        <div class="apvi-sec-title">Dân số & Hộ dân cư (2020)</div>
        <div class="apvi-row"><span>Dân số</span><span>${pop} người</span></div>
        <div class="apvi-row"><span>Số hộ dân cư</span><span>${hh} hộ</span></div>
      </div>
      <div class="apvi-section">
        <div class="apvi-sec-title">Tiềm năng bức xạ mặt trời</div>
        <div class="apvi-row"><span>GHI trung bình</span><span>${ghi} kWh/m²/năm</span></div>
        <div class="apvi-row"><span>PVOUT lý thuyết</span><span>${pvout} kWh/kWp/năm</span></div>
        <div class="apvi-row"><span>Nhiệt độ TB</span><span>${temp} °C</span></div>
        <div class="apvi-row"><span>Tiềm năng LT (30% hộ×5kWp)</span><span>${pot}</span></div>
      </div>
      <div class="apvi-section">
        <div class="apvi-sec-title">Điện mặt trời áp mái — ${currentMonth}</div>
        ${rtsHtml}
      </div>
    </div>`;

  L.popup({ maxWidth:420, className:'apvi-leaflet-popup' })
    .setLatLng(latlng).setContent(html).openOn(map);
};

// ── TOP PROVINCES ────────────────────────────────────────────
function updateTopProvinces() {
  const vals = [];
  for (const [geoName, data] of Object.entries(provinceData)) {
    const m = data.months && data.months[currentMonth];
    if (!m) continue;
    let val;
    if (currentMapMetric === 'capacity')   val = m.total_capacity_kwp/1000;
    else if (currentMapMetric === 'systems') val = m.total_systems;
    else val = m.monthly_mwh;
    vals.push({ name: data.name_vi || geoName, val });
  }
  vals.sort((a,b)=>b.val-a.val);
  const top10 = vals.slice(0,10).reverse();
  const unit = currentMapMetric==='capacity'?'MWp':currentMapMetric==='systems'?'':' MWh';

  if (charts.topProvinces) charts.topProvinces.destroy();
  charts.topProvinces = new Chart(document.getElementById('chartTopProvinces'), {
    type:'bar',
    data:{ labels:top10.map(p=>p.name), datasets:[{
      label:METRIC_LABELS[currentMapMetric],
      data:top10.map(p=>Math.round(p.val*10)/10),
      backgroundColor:top10.map((_,i)=>`rgba(26,115,232,${0.4+i/(top10.length-1)*0.6})`),
      borderRadius:4, barPercentage:0.7,
    }]},
    options:{
      indexAxis:'y', responsive:true, maintainAspectRatio:true,
      plugins:{ legend:{display:false}, tooltip:{backgroundColor:'rgba(0,0,0,0.8)',cornerRadius:8,
        callbacks:{ label:ctx=>`${fmtDec(ctx.raw)}${unit}` }} },
      scales:{
        x:{ grid:{color:'#f0f0f0'}, title:{display:true,text:METRIC_LABELS[currentMapMetric]}, ticks:{font:{size:11}} },
        y:{ grid:{display:false}, ticks:{font:{size:11}} },
      }
    }
  });
}

// ── QUERY PANEL ──────────────────────────────────────────────
window.switchQueryTab = function(tab, btn) {
  document.querySelectorAll('.qtab').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.qtab-content').forEach(c=>c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('tab'+tab.charAt(0).toUpperCase()+tab.slice(1)).classList.add('active');
};

window.runSearch = function() {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const month = document.getElementById('searchMonth').value;
  const container = document.getElementById('searchResults');
  if (!q) { container.innerHTML=''; return; }
  const matched = Object.entries(provinceData).filter(([k,v])=>
    (v.name_vi||k).toLowerCase().includes(q) || k.toLowerCase().includes(q)
  );
  if (!matched.length) { container.innerHTML=`<div class="no-result">Không tìm thấy "<b>${q}</b>"</div>`; return; }
  container.innerHTML = matched.map(([geo, data]) => {
    const months = month ? [month] : Object.keys(data.months||{}).slice(-3);
    return months.map(mo => {
      const m = data.months && data.months[mo];
      if (!m) return '';
      return `<div class="result-card">
        <h4>${data.name_vi||geo} — ${mo}</h4>
        <div class="result-metrics">
          <div class="result-metric"><span class="rm-label">Hệ thống</span><span class="rm-value">${fmtNum(m.total_systems)}</span></div>
          <div class="result-metric"><span class="rm-label">Công suất</span><span class="rm-value">${fmtDec(m.total_capacity_kwp/1000)} MWp</span></div>
          <div class="result-metric"><span class="rm-label">Sản lượng</span><span class="rm-value">${fmtNum(m.monthly_mwh)} MWh</span></div>
        </div></div>`;
    }).join('');
  }).join('');
};

window.runFilter = function() {
  const month = document.getElementById('filterMonth').value;
  const metric = document.getElementById('filterMetric').value;
  const topN = document.getElementById('filterTop').value;
  const container = document.getElementById('filterResults');
  if (!month) { container.innerHTML=`<div class="no-result">Vui lòng chọn tháng</div>`; return; }
  let rows = Object.entries(provinceData).map(([geo,data])=>{
    const m = data.months && data.months[month]; if (!m) return null;
    let val = metric==='capacity'?m.total_capacity_kwp/1000:metric==='systems'?m.total_systems:m.monthly_mwh;
    return { name:data.name_vi||geo, val, systems:m.total_systems, capacity:m.total_capacity_kwp/1000, mwh:m.monthly_mwh };
  }).filter(Boolean).sort((a,b)=>b.val-a.val);
  if (topN!=='all') rows=rows.slice(0,parseInt(topN));
  const tableRows = rows.map((r,i)=>{
    const rank=i+1, bc=rank===1?'gold':rank===2?'silver':rank===3?'bronze':'';
    return `<tr><td><span class="rank-badge ${bc}">${rank}</span></td><td><strong>${r.name}</strong></td><td>${fmtDec(r.capacity)} MWp</td><td>${fmtNum(r.systems)}</td><td>${fmtNum(r.mwh)} MWh</td></tr>`;
  }).join('');
  container.innerHTML=`<p style="font-size:13px;color:var(--text-secondary);margin-bottom:10px">${rows.length} tỉnh — tháng <b>${month}</b></p>
    <table class="filter-table"><thead><tr><th>#</th><th>Tỉnh</th><th>Công suất</th><th>Hệ thống</th><th>Sản lượng</th></tr></thead><tbody>${tableRows}</tbody></table>`;
};

window.suggestProvince = function(inputId, listId) {
  const q = document.getElementById(inputId).value.trim().toLowerCase();
  const list = document.getElementById(listId);
  if (!q) { list.innerHTML=''; return; }
  const matched = Object.entries(provinceData).filter(([k,v])=>
    (v.name_vi||k).toLowerCase().includes(q)||k.toLowerCase().includes(q)
  ).slice(0,6);
  list.innerHTML = matched.map(([geo,data])=>
    `<div class="suggest-item" onclick="selectProvince('${inputId}','${listId}','${geo}')">${data.name_vi||geo}</div>`
  ).join('');
};

window.selectProvince = function(inputId, listId, geoName) {
  const data = provinceData[geoName];
  document.getElementById(inputId).value = data ? (data.name_vi||geoName) : geoName;
  document.getElementById(inputId).dataset.geo = geoName;
  document.getElementById(listId).innerHTML='';
};

window.runCompare = function() {
  const inA = document.getElementById('compareA');
  const inB = document.getElementById('compareB');
  const geoA = inA.dataset.geo || Object.keys(provinceData).find(k=>(provinceData[k].name_vi||k)===inA.value);
  const geoB = inB.dataset.geo || Object.keys(provinceData).find(k=>(provinceData[k].name_vi||k)===inB.value);
  const container = document.getElementById('compareResults');
  if (!geoA) { container.innerHTML=`<div class="no-result">Không tìm thấy: <b>${inA.value}</b></div>`; return; }
  if (!geoB) { container.innerHTML=`<div class="no-result">Không tìm thấy: <b>${inB.value}</b></div>`; return; }
  const dA=provinceData[geoA], dB=provinceData[geoB];
  const lastMonth = monthlySummary[monthlySummary.length-1].month;
  const mA=dA.months&&dA.months[lastMonth]||{}, mB=dB.months&&dB.months[lastMonth]||{};
  const capA=(mA.total_capacity_kwp||0)/1000, capB=(mB.total_capacity_kwp||0)/1000;
  const sysA=mA.total_systems||0, sysB=mB.total_systems||0;
  const mwhA=mA.monthly_mwh||0, mwhB=mB.monthly_mwh||0;
  const nameA=dA.name_vi||geoA, nameB=dB.name_vi||geoB;
  const row=(lbl,vA,vB,fmt)=>`<tr><td>${lbl}</td><td class="${vA>vB?'winner-a':''}">${fmt(vA)}</td><td class="${vB>vA?'winner-b':''}">${fmt(vB)}</td></tr>`;
  container.innerHTML=`<p style="font-size:13px;color:var(--text-secondary);margin-bottom:10px">Tháng <b>${lastMonth}</b></p>
    <table class="compare-table"><thead><tr><th>Chỉ số</th><th class="col-a">${nameA}</th><th class="col-b">${nameB}</th></tr></thead><tbody>
    ${row('Công suất (MWp)',capA,capB,v=>fmtDec(v)+' MWp')}
    ${row('Số hệ thống',sysA,sysB,v=>fmtNum(v))}
    ${row('Sản lượng (MWh)',mwhA,mwhB,v=>fmtNum(v)+' MWh')}
    </tbody></table>
    <p style="font-size:12px;color:var(--text-secondary);margin-top:8px"><span style="color:var(--primary);font-weight:600">Xanh</span> / <span style="color:#ea4335;font-weight:600">đỏ</span> = tỉnh dẫn đầu</p>`;
};

// ── INIT ─────────────────────────────────────────────────────
async function init() {
  try {
    await loadData();
    populateMonthSelect();
    populateQueryMonthSelects();
    updateKPIs();
    createCharts();
    initMap();
    updateTopProvinces();
  } catch(err) {
    console.error('Failed:', err);
    document.querySelector('main').innerHTML =
      '<div class="loading">Failed to load data. Please ensure JSON files exist in the data/ folder.</div>';
  }
}

init();
