// ====== CONSTANTES TARIFA ======
const TARIFFS = {
  1: { flag: 1.53, perKm: 0.77, label: "Tarifa 1" },
  2: { flag: 1.90, perKm: 0.99, label: "Tarifa 2" },
  3: { flag: 0, perKm: 0, label: "Tarifa 3 (+20%)" },
  7: { flag: 3.66, perKm: 0.71, label: "Tarifa 7 (interurbana)" },
  8: { flag: 3.60, perKm: 0.82, label: "Tarifa 8 (interurbana)" },
};
const SUP = { BAG_PRICE: 0.56, STATION: 0.90, ZONES: 1.17, CORTADURA: 4.91, SEATS: 1.00 };
const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

const MIN_FARES = { 1: 3.92, 2: 4.87, 7: 3.83, 8: 4.51 };

// ====== HELPERS ======
const $ = (sel)=>document.querySelector(sel);
const $$ = (sel)=>Array.from(document.querySelectorAll(sel));
const r2 = (n)=>Math.round((n + Number.EPSILON)*100)/100;
const num = (v)=> { const n=parseFloat(v); return isNaN(n)?0:n; };
const iint = (v)=> { const n=parseInt(v,10); return isNaN(n)?0:Math.max(0,n); };

function setChecked(el, val){ if(el) el.setAttribute('aria-checked', val?'true':'false'); }
function isChecked(el){ return !!(el && el.getAttribute('aria-checked')==='true'); }

const getSelectedTariffKey = ()=> ($('.seg.tariff[aria-checked="true"]')?.dataset.key) || '1';
const getT3BaseKey = ()=> ($('.seg.t3base[aria-checked="true"]')?.dataset.key) || '1';

// ====== VARIABLES DE MAPA ======
let map, originMarker, destMarker, routePolyline;
let originCoords = null, destCoords = null;

// ====== CALCULA TOTALES ======
function computeTotals(){
  const km = num($('#km')?.value);
  let sel = getSelectedTariffKey();
  const isT3 = sel === '3';

  let kmFact = (sel === '7' || sel === '8') ? km * 2 : km;

  if (!isT3 && !TARIFFS[sel]) sel = '1';

  let priceKm, flag, label;
  if(isT3){
    let baseKey = getT3BaseKey();
    if(!TARIFFS[baseKey]) baseKey='1';
    const t = TARIFFS[baseKey];
    priceKm = t.perKm; flag = t.flag;
    label = `Tarifa 3 (20% sobre ${t.label})`;
  } else {
    const t = TARIFFS[sel];
    priceKm = t.perKm; flag = t.flag; label = t.label;
  }

  if ((sel === '7' || sel === '8') && kmFact >= 12) {
    flag = 0;
  }

  const subtotalKm = r2(kmFact * priceKm);
  let base = r2(subtotalKm + flag);
  let recargo = 0;
  if(isT3){ recargo = r2(base * 0.20); base = r2(base + recargo); }

  if(isT3){
    let baseKey = getT3BaseKey();
    const minBase = MIN_FARES[baseKey] || 0;
    if(base - recargo < minBase) base = r2(minBase + recargo);
  } else {
    const min = MIN_FARES[sel] || 0;
    if(base < min) base = min;
  }

  const bags = iint($('#s-bags')?.value);
  const stOn = isChecked($('.sup[data-key="station"]'));
  const znOn = isChecked($('.sup[data-key="zones"]'));
  const ctOn = isChecked($('.sup[data-key="cortadura"]'));
  const seOn = isChecked($('.sup[data-key="seats"]'));

  const bagsCost = r2(bags * SUP.BAG_PRICE);
  const supTotal = r2(bagsCost + (stOn?SUP.STATION:0) + (znOn?SUP.ZONES:0) + (ctOn?SUP.CORTADURA:0) + (seOn?SUP.SEATS:0));

  return {
    km, kmFact, priceKm, flag, subtotalKm, isT3, recargo, label, finalTotal: r2(base + supTotal),
    bags, bagsCost, stOn, znOn, ctOn, seOn,
    stCost: stOn?SUP.STATION:0, znCost: znOn?SUP.ZONES:0, ctCost: ctOn?SUP.CORTADURA:0, seCost: seOn?SUP.SEATS:0
  };
}

function updateUI(){
  try {
    const isT3 = getSelectedTariffKey()==='3';
    $('#t3-base-wrap')?.classList.toggle('hidden', !isT3);

    const C = computeTotals();

    $('#result-label').textContent = C.label;
    $('#result-total').textContent = EUR.format(C.finalTotal);

    $('#bk-km-introducidos').textContent = C.km.toFixed(2) + " km";
    $('#bk-km-facturables').textContent = C.kmFact.toFixed(2) + " km";
    $('#bk-precio-km').textContent = EUR.format(C.priceKm);
    $('#bk-subtotal-km').textContent = EUR.format(C.subtotalKm);
    $('#bk-bajada').textContent = EUR.format(C.flag);

    $('#row-recargo')?.classList.toggle('hidden', !C.isT3);
    if(C.isT3 && $('#bk-recargo')) $('#bk-recargo').textContent = EUR.format(C.recargo);

    const rowBags = $('#row-bags');
    if(rowBags){
      if(C.bags>0){ 
        rowBags.classList.remove('hidden'); 
        rowBags.querySelector('.label').textContent = `Maletas (${C.bags})`; 
        if($('#bk-bags')) $('#bk-bags').textContent = EUR.format(C.bagsCost); 
      } else {
        rowBags.classList.add('hidden');
      }
    }
    
    [['station', C.stOn, C.stCost], ['zones', C.znOn, C.znCost], ['cortadura', C.ctOn, C.ctCost], ['seats', C.seOn, C.seCost]].forEach(([k, on, cost]) => {
      $(`#row-${k}`)?.classList.toggle('hidden', !on);
      if(on && $(`#bk-${k}`)) $(`#bk-${k}`).textContent = EUR.format(cost);
    });

    if($('#bk-total')) $('#bk-total').textContent = EUR.format(C.finalTotal);
    localStorage.setItem('taxicalc-tariff', getSelectedTariffKey());
  } catch (e) { console.error(e); }
}

function selectSeg(el, groupSel){
  $$(groupSel).forEach(s=>setChecked(s,false));
  setChecked(el,true);
  updateUI();
}

window.toggleSup = function(el){ setChecked(el, !isChecked(el)); updateUI(); };

// ====== INICIALIZAR MAPA ======
function initMap() {
  map = L.map('map', { zoomControl: false }).setView([36.5297, -6.2926], 11);
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  setupPhotonAutocomplete($('#origin-input'), $('#origin-suggestions'), true);
  setupPhotonAutocomplete($('#dest-input'), $('#dest-suggestions'), false);
  
  setupGeolocation();
}

// ====== BUSCADOR SEGURO Y PROTEGIDO DE PHOTON ======
function setupPhotonAutocomplete(inputEl, sugEl, isOrigin) {
  let debounceTimeout;
  if (!inputEl || !sugEl) return;

  inputEl.addEventListener('input', () => {
    clearTimeout(debounceTimeout);
    const query = inputEl.value.trim();
    if (query.length < 3) { sugEl.classList.add('hidden'); return; }

    debounceTimeout = setTimeout(() => {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=36.5297&lon=-6.2926&limit=5`;

      fetch(url)
        .then(res => res.json())
        .then(data => {
          sugEl.innerHTML = '';
          if (!data || !data.features || data.features.length === 0) { sugEl.classList.add('hidden'); return; }
          
          data.features.forEach(feature => {
            if (!feature.properties || !feature.geometry) return;
            const props = feature.properties;
            
            let parts = [];
            if (props.name) parts.push(props.name);
            if (props.street && props.street !== props.name) parts.push(props.street);
            if (props.city) parts.push(props.city);
            else if (props.town) parts.push(props.town);
            
            let displayName = parts.join(', ');
            if (!displayName) displayName = props.district || 'Dirección encontrada';

            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = displayName;
            
            div.addEventListener('click', () => {
              inputEl.value = displayName;
              sugEl.classList.add('hidden');
              
              const coords = [feature.geometry.coordinates[1], feature.geometry.coordinates[0]];
              if (isOrigin) { originCoords = coords; } else { destCoords = coords; }
              
              handleCoordsUpdated();
            });
            sugEl.appendChild(div);
          });
          sugEl.classList.remove('hidden');
        }).catch(err => console.error("Error en buscador:", err));
    }, 400);
  });

  document.addEventListener('click', (e) => {
    if (e.target !== inputEl) sugEl.classList.add('hidden');
  });
}

// ====== LOGICA DE GEOLOCALIZACIÓN Y UBICACIÓN ACTUAL ======
function setupGeolocation() {
  const geoBtn = $('#geo-btn');
  const originInput = $('#origin-input');
  if (!geoBtn || !originInput) return;

  geoBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showToast("Tu navegador no soporta geolocalización");
      return;
    }

    geoBtn.textContent = "⏳";
    showToast("Localizando tu posición...");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        originCoords = [lat, lon];

        fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`)
          .then(res => res.json())
          .then(data => {
            geoBtn.textContent = "📍";
            
            if (data && data.features && data.features.length > 0) {
              const props = data.features[0].properties;
              let parts = [];
              if (props.name) parts.push(props.name);
              if (props.street && props.street !== props.name) parts.push(props.street);
              if (props.city) parts.push(props.city);
              
              let streetName = parts.join(', ');
              if (!streetName) streetName = props.district || "Mi ubicación";
              
              originInput.value = streetName;
            } else {
              originInput.value = `Ubicación: ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
            }
            
            handleCoordsUpdated();
            showToast("¡Ubicación fijada!");
          })
          .catch(err => {
            console.error("Error en geocoding inverso:", err);
            geoBtn.textContent = "📍";
            originInput.value = `Ubicación: ${lat.toFixed(4)}, ${lon.toFixed(4)}`;
            handleCoordsUpdated();
          });
      },
      (error) => {
        geoBtn.textContent = "📍";
        console.error("Error de geolocalización:", error);
        if (error.code === 1) showToast("Permiso de ubicación denegado");
        else showToast("No se pudo obtener tu ubicación");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

function handleCoordsUpdated() {
  if (originMarker) map.removeLayer(originMarker);
  if (destMarker) map.removeLayer(destMarker);
  if (routePolyline) map.removeLayer(routePolyline);

  if (originCoords) originMarker = L.marker(originCoords).addTo(map).bindPopup("Origen");
  if (destCoords) destMarker = L.marker(destCoords).addTo(map).bindPopup("Destino");

  if (originCoords && destCoords) {
    fetch(`https://router.project-osrm.org/route/v1/driving/${originCoords[1]},${originCoords[0]};${destCoords[1]},${destCoords[0]}?overview=full&geometries=geojson`)
      .then(res => res.json())
      .then(data => {
        if (data && data.routes && data.routes.length > 0) {
          const route = data.routes[0];
          const distanceKm = route.distance / 1000;
          
          $('#km').value = distanceKm;
          
          routePolyline = L.geoJSON(route.geometry, {
            style: { color: '#8a002c', weight: 5, opacity: 0.8 }
          }).addTo(map);

          map.fitBounds(routePolyline.getBounds(), { padding: [40, 40] });
          updateUI();
        }
      }).catch(err => console.error("Error obtuvo ruta: ", err));
  } else if (originCoords) {
    map.setView(originCoords, 14);
  } else if (destCoords) {
    map.setView(destCoords, 14);
  }
}

function copyImporte(){
  const t = $('#result-total')?.textContent?.trim() || '';
  if(navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(t).then(()=>showToast('Importe copiado')).catch(()=>showToast('No se pudo copiar'));
  }else{
    const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); showToast('Importe copiado'); }catch(_){ showToast('No se pudo copiar'); }
    document.body.removeChild(ta);
  }
}

function showToast(msg){
  const el = $('#toast'); if(!el) return;
  el.textContent = msg; el.classList.add('show');
  setTimeout(()=>el.classList.remove('show'),1400);
}

// ====== ARRANQUE ======
window.addEventListener('DOMContentLoaded', ()=>{
  initMap();

  const savedTariff = localStorage.getItem('taxicalc-tariff');
  if(savedTariff && $(`.seg.tariff[data-key=\"${savedTariff}\"]`)) selectSeg($(`.seg.tariff[data-key=\"${savedTariff}\"]`), '.seg.tariff');

  $$('.seg.tariff').forEach(el=>el.addEventListener('click', ()=>selectSeg(el,'.seg.tariff')));
  $$('.seg.t3base').forEach(el=>el.addEventListener('click', ()=>selectSeg(el,'.seg.t3base')));

  $('#s-bags')?.addEventListener('input', (e)=>{ e.target.value = e.target.value.replace(/[^0-9]/g,''); updateUI(); });

  updateUI();

  // ACTIVADOR DE LA APP (PWA)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(() => console.log('Service Worker registrado correctamente'))
      .catch((err) => console.error('Error al registrar Service Worker', err));
  }
});