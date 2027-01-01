/* ================================================================
   GREENBACK — Pure SVG Interactive Charts
   (Zero external dependencies; crisp at any DPR)
   ================================================================ */

const Tooltip = {
  el() {
    return document.getElementById('chartTooltip');
  },
  show(evt, title, bodyHtml) {
    const el = this.el();
    if (!el) return;
    el.innerHTML = `<strong>${escapeHtml(title)}</strong><div>${bodyHtml}</div>`;
    el.hidden = false;
    this.move(evt);
  },
  move(evt) {
    const el = this.el();
    if (!el || el.hidden) return;
    const pad = 14;
    const rect = el.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    if (x + rect.width > window.innerWidth - 12) x = evt.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 12) y = evt.clientY - rect.height - pad;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  },
  hide() {
    const el = this.el();
    if (el) el.hidden = true;
  },
};

function bindTooltip(el, title, bodyHtml) {
  el.addEventListener('mouseenter', (e) => Tooltip.show(e, title, bodyHtml));
  el.addEventListener('mousemove', (e) => Tooltip.move(e));
  el.addEventListener('mouseleave', () => Tooltip.hide());
}

/* ==================== 1. CASH FLOW SANKEY DIAGRAM ==================== */
function renderCashFlowSankey(container, totals) {
  if (!container) return;
  const { income, essentials, debt, lifestyle, savings, leftover } = totals;
  const totalOut = essentials + debt + lifestyle + savings;
  const totalRight = Math.max(income, totalOut);

  if (totalRight <= 0) {
    container.innerHTML = `<div class="empty-state"><strong>No cash flow logged for this period</strong><p>Complete a weekly check-in to see your money split visually.</p></div>`;
    return;
  }

  const W = 900;
  const H = 260;
  const leftX = 116;
  const leftW = 24;
  const rightX = 636;
  const rightW = 24;
  const topPad = 24;
  const botPad = 24;
  const availH = H - topPad - botPad;

  const nodes = [
    { key: 'essentials', label: 'Essentials & Bills', value: essentials, color: '#2F6690' },
    { key: 'debt', label: 'Debt Payments', value: debt, color: '#B84A39' },
    { key: 'lifestyle', label: 'Lifestyle & Variable', value: lifestyle, color: '#C98A2C' },
    { key: 'savings', label: 'Savings & Investing', value: savings, color: '#1B7A54' },
  ];
  if (leftover > 0.5) {
    nodes.push({ key: 'leftover', label: 'Unallocated Cash Left', value: leftover, color: '#3FA776' });
  }
  const activeNodes = nodes.filter((n) => n.value > 0.5);
  const gap = 10;
  const usableH = availH - Math.max(0, activeNodes.length - 1) * gap;
  const scale = usableH / Math.max(totalRight, 1);

  const incomeH = Math.max(20, income * scale);
  const incomeY = topPad + (availH - incomeH) / 2;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Cash flow diagram showing where income goes');

  // Ribbons
  let srcCursor = incomeY;
  let dstCursor = topPad;

  activeNodes.forEach((node) => {
    const h = Math.max(10, node.value * scale);
    const srcH = income > 0 ? Math.min(incomeY + incomeH - srcCursor, (node.value / Math.max(income, totalOut)) * incomeH) : 0;
    const x1 = leftX + leftW;
    const x2 = rightX;
    const mx = (x1 + x2) / 2;

    if (srcH > 0) {
      const path = document.createElementNS(svgNS, 'path');
      const y1a = srcCursor;
      const y1b = srcCursor + srcH;
      const y2a = dstCursor;
      const y2b = dstCursor + h;
      const d = `M ${x1} ${y1a} C ${mx} ${y1a}, ${mx} ${y2a}, ${x2} ${y2a} L ${x2} ${y2b} C ${mx} ${y2b}, ${mx} ${y1b}, ${x1} ${y1b} Z`;
      path.setAttribute('d', d);
      path.setAttribute('fill', node.color);
      path.setAttribute('opacity', '0.32');
      path.setAttribute('class', 'sankey-ribbon');
      const pct = income > 0 ? ((node.value / income) * 100).toFixed(1) : '0.0';
      bindTooltip(path, `Income → ${node.label}`, `${fmtMoneyExact(node.value)} (${pct}% of income)`);
      svg.appendChild(path);
    }

    // Right node bar
    const rect = document.createElementNS(svgNS, 'rect');
    rect.setAttribute('x', rightX);
    rect.setAttribute('y', dstCursor);
    rect.setAttribute('width', rightW);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', '5');
    rect.setAttribute('fill', node.color);
    const pct = income > 0 ? ((node.value / income) * 100).toFixed(1) : '0.0';
    bindTooltip(rect, node.label, `${fmtMoneyExact(node.value)} (${pct}% of income)`);
    svg.appendChild(rect);

    // Label right
    const midY = dstCursor + h / 2;
    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('x', rightX + rightW + 12);
    label.setAttribute('y', midY - (h >= 24 ? 3 : -4));
    label.setAttribute('font-size', '12.5');
    label.setAttribute('font-weight', '700');
    label.setAttribute('fill', '#11211B');
    label.textContent = node.label;
    svg.appendChild(label);

    const valTxt = document.createElementNS(svgNS, 'text');
    if (h >= 24) {
      valTxt.setAttribute('x', rightX + rightW + 12);
      valTxt.setAttribute('y', midY + 12);
      valTxt.setAttribute('font-size', '11.5');
      valTxt.setAttribute('fill', '#52665E');
      valTxt.setAttribute('font-weight', '600');
      valTxt.textContent = `${fmtMoney(node.value)}  ·  ${pct}%`;
    } else {
      valTxt.setAttribute('x', W - 8);
      valTxt.setAttribute('y', midY + 4);
      valTxt.setAttribute('text-anchor', 'end');
      valTxt.setAttribute('font-size', '11.5');
      valTxt.setAttribute('fill', '#52665E');
      valTxt.setAttribute('font-weight', '600');
      valTxt.textContent = `${fmtMoney(node.value)} (${pct}%)`;
    }
    svg.appendChild(valTxt);

    srcCursor += srcH;
    dstCursor += h + gap;
  });

  // Left income node
  const incRect = document.createElementNS(svgNS, 'rect');
  incRect.setAttribute('x', leftX);
  incRect.setAttribute('y', incomeY);
  incRect.setAttribute('width', leftW);
  incRect.setAttribute('height', incomeH);
  incRect.setAttribute('rx', '6');
  incRect.setAttribute('fill', '#0B3D2E');
  bindTooltip(incRect, 'Total Income', `${fmtMoneyExact(income)}<br>Total Outflows: ${fmtMoneyExact(totalOut)}`);
  svg.appendChild(incRect);

  const incLabel = document.createElementNS(svgNS, 'text');
  incLabel.setAttribute('x', leftX - 12);
  incLabel.setAttribute('y', incomeY + incomeH / 2 - 4);
  incLabel.setAttribute('text-anchor', 'end');
  incLabel.setAttribute('font-size', '12.5');
  incLabel.setAttribute('font-weight', '700');
  incLabel.setAttribute('fill', '#0B3D2E');
  incLabel.textContent = 'Income';
  svg.appendChild(incLabel);

  const incVal = document.createElementNS(svgNS, 'text');
  incVal.setAttribute('x', leftX - 12);
  incVal.setAttribute('y', incomeY + incomeH / 2 + 13);
  incVal.setAttribute('text-anchor', 'end');
  incVal.setAttribute('font-size', '14');
  incVal.setAttribute('font-weight', '800');
  incVal.setAttribute('fill', '#1B7A54');
  incVal.textContent = fmtMoney(income);
  svg.appendChild(incVal);

  // Overspend badge if outflows > income
  if (leftover < -0.5) {
    const warn = document.createElementNS(svgNS, 'text');
    warn.setAttribute('x', W / 2);
    warn.setAttribute('y', H - 4);
    warn.setAttribute('text-anchor', 'middle');
    warn.setAttribute('font-size', '11.5');
    warn.setAttribute('font-weight', '700');
    warn.setAttribute('fill', '#B84A39');
    warn.textContent = `Outflows exceeded income by ${fmtMoney(Math.abs(leftover))} (covered from cash reserves)`;
    svg.appendChild(warn);
  }

  container.innerHTML = '';
  container.appendChild(svg);
}

/* ==================== 2. WEEKLY TREND GROUPED BAR + NET LINE ==================== */
function renderWeeklyTrendChart(container, series) {
  if (!container) return;
  if (!series.length) {
    container.innerHTML = `<div class="empty-state"><strong>No weekly check-ins yet</strong><p>Log a week to unlock your income vs. spending trend.</p></div>`;
    return;
  }

  const W = 620;
  const H = 250;
  const pad = { top: 20, right: 16, bottom: 36, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const rawMax = Math.max(
    100,
    ...series.flatMap((d) => [d.income, d.spendAndDebt, d.savings, Math.abs(d.net)])
  );
  const rawMin = Math.min(0, ...series.map((d) => d.net));
  const rawSpan = Math.max(100, rawMax - rawMin);
  const roughStep = rawSpan / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceStep = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const minVal = rawMin < 0 ? Math.floor(rawMin / niceStep) * niceStep : 0;
  const maxVal = Math.ceil((rawMax * 1.05) / niceStep) * niceStep;
  const range = Math.max(niceStep, maxVal - minVal);
  const yScale = (v) => pad.top + ((maxVal - v) / range) * plotH;
  const zeroY = yScale(0);

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  // Horizontal grid lines at clean round ticks
  for (let val = minVal; val <= maxVal + 0.01; val += niceStep) {
    const y = yScale(val);
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', pad.left);
    line.setAttribute('x2', W - pad.right);
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    line.setAttribute('stroke', Math.abs(val) < 1 ? '#B8C7BF' : '#EBF0EC');
    line.setAttribute('stroke-width', Math.abs(val) < 1 ? '1.3' : '1');
    svg.appendChild(line);

    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', pad.left - 8);
    lbl.setAttribute('y', y + 4);
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('font-size', '10.5');
    lbl.setAttribute('fill', '#788B83');
    lbl.textContent = fmtCompactMoney(val);
    svg.appendChild(lbl);
  }

  // Zero axis line
  const zLine = document.createElementNS(svgNS, 'line');
  zLine.setAttribute('x1', pad.left);
  zLine.setAttribute('x2', W - pad.right);
  zLine.setAttribute('y1', zeroY);
  zLine.setAttribute('y2', zeroY);
  zLine.setAttribute('stroke', '#9FB1A8');
  zLine.setAttribute('stroke-width', '1');
  svg.appendChild(zLine);

  const slotW = plotW / series.length;
  const barW = Math.min(18, Math.max(7, (slotW - 18) / 3));
  const netPoints = [];

  series.forEach((d, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const groupX = cx - (barW * 3 + 4) / 2;

    const bars = [
      { val: d.income, color: '#1B7A54', name: 'Income' },
      { val: d.spendAndDebt, color: '#B84A39', name: 'Spend & Debt' },
      { val: d.savings, color: '#0B3D2E', name: 'Savings' },
    ];

    const tipBody = `
      Income: ${fmtMoney(d.income)}<br>
      Spend &amp; Debt: ${fmtMoney(d.spendAndDebt)}<br>
      Savings: ${fmtMoney(d.savings)}<br>
      Net Leftover: ${fmtMoney(d.net)}
    `;

    bars.forEach((b, bi) => {
      const h = Math.max(0, zeroY - yScale(b.val));
      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', groupX + bi * (barW + 2));
      rect.setAttribute('y', zeroY - h);
      rect.setAttribute('width', barW);
      rect.setAttribute('height', h);
      rect.setAttribute('rx', '3');
      rect.setAttribute('fill', b.color);
      bindTooltip(rect, `Week of ${d.label}`, tipBody);
      svg.appendChild(rect);
    });

    netPoints.push({ x: cx, y: yScale(d.net), data: d, tipBody });

    const xl = document.createElementNS(svgNS, 'text');
    xl.setAttribute('x', cx);
    xl.setAttribute('y', H - 12);
    xl.setAttribute('text-anchor', 'middle');
    xl.setAttribute('font-size', '11');
    xl.setAttribute('font-weight', '600');
    xl.setAttribute('fill', '#52665E');
    xl.textContent = d.label;
    svg.appendChild(xl);
  });

  // Net cash flow line overlay
  if (netPoints.length > 1) {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute(
      'd',
      netPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
    );
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#B8860B');
    path.setAttribute('stroke-width', '2.4');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
  }

  netPoints.forEach((p) => {
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#FFFFFF');
    dot.setAttribute('stroke', '#B8860B');
    dot.setAttribute('stroke-width', '2.2');
    bindTooltip(dot, `Net Cash — ${p.data.label}`, p.tipBody);
    svg.appendChild(dot);
  });

  container.innerHTML = '';
  container.appendChild(svg);
}

/* ==================== 3. SPENDING DONUT CHART ==================== */
function renderDonutChart(container, segments, centerLabel, centerValue) {
  if (!container) return;
  const total = segments.reduce((s, x) => s + x.value, 0);
  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  const strokeW = 24;
  const circ = 2 * Math.PI * r;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);

  // Track ring
  const track = document.createElementNS(svgNS, 'circle');
  track.setAttribute('cx', cx);
  track.setAttribute('cy', cy);
  track.setAttribute('r', r);
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', '#EDF2EE');
  track.setAttribute('stroke-width', strokeW);
  svg.appendChild(track);

  if (total > 0) {
    let offset = 0;
    segments.forEach((seg) => {
      const frac = seg.value / total;
      const dash = frac * circ;
      const arc = document.createElementNS(svgNS, 'circle');
      arc.setAttribute('cx', cx);
      arc.setAttribute('cy', cy);
      arc.setAttribute('r', r);
      arc.setAttribute('fill', 'none');
      arc.setAttribute('stroke', seg.color);
      arc.setAttribute('stroke-width', strokeW);
      arc.setAttribute('stroke-dasharray', `${Math.max(1, dash - 1.5)} ${circ}`);
      arc.setAttribute('stroke-dashoffset', -offset);
      arc.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
      arc.style.cursor = 'pointer';
      bindTooltip(arc, seg.label, `${fmtMoneyExact(seg.value)} (${(frac * 100).toFixed(1)}%)`);
      svg.appendChild(arc);
      offset += dash;
    });
  }

  const topTxt = document.createElementNS(svgNS, 'text');
  topTxt.setAttribute('x', cx);
  topTxt.setAttribute('y', cy - 6);
  topTxt.setAttribute('text-anchor', 'middle');
  topTxt.setAttribute('font-size', '10.5');
  topTxt.setAttribute('font-weight', '600');
  topTxt.setAttribute('fill', '#788B83');
  topTxt.textContent = centerLabel;
  svg.appendChild(topTxt);

  const valTxt = document.createElementNS(svgNS, 'text');
  valTxt.setAttribute('x', cx);
  valTxt.setAttribute('y', cy + 14);
  valTxt.setAttribute('text-anchor', 'middle');
  valTxt.setAttribute('font-size', '18');
  valTxt.setAttribute('font-weight', '800');
  valTxt.setAttribute('fill', '#0B3D2E');
  valTxt.textContent = centerValue;
  svg.appendChild(valTxt);

  container.innerHTML = '';
  container.appendChild(svg);
}

/* ==================== 4. DEBT PAYOFF CURVE ==================== */
function renderPayoffCurve(container, baseTimeline, stratTimeline) {
  if (!container) return;
  if (!stratTimeline.length || stratTimeline[0] <= 0) {
    container.innerHTML = `<div class="empty-state"><strong>Zero debt!</strong><p>Add debts above to project payoff curves.</p></div>`;
    return;
  }

  const W = 620;
  const H = 260;
  const pad = { top: 20, right: 20, bottom: 34, left: 58 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxMonths = Math.max(baseTimeline.length, stratTimeline.length, 2) - 1;
  const maxBal = Math.max(baseTimeline[0] || 0, stratTimeline[0] || 0, 100);

  const xScale = (m) => pad.left + (m / maxMonths) * plotW;
  const yScale = (b) => pad.top + ((maxBal - b) / maxBal) * plotH;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  // Grid
  for (let i = 0; i <= 4; i++) {
    const val = (maxBal / 4) * i;
    const y = yScale(val);
    const gl = document.createElementNS(svgNS, 'line');
    gl.setAttribute('x1', pad.left);
    gl.setAttribute('x2', W - pad.right);
    gl.setAttribute('y1', y);
    gl.setAttribute('y2', y);
    gl.setAttribute('stroke', '#EBF0EC');
    svg.appendChild(gl);

    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', pad.left - 8);
    lbl.setAttribute('y', y + 4);
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('font-size', '10.5');
    lbl.setAttribute('fill', '#788B83');
    lbl.textContent = fmtCompactMoney(val);
    svg.appendChild(lbl);
  }

  // X ticks
  const tickCount = Math.min(6, maxMonths);
  for (let i = 0; i <= tickCount; i++) {
    const m = Math.round((maxMonths / tickCount) * i);
    const x = xScale(m);
    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', x);
    lbl.setAttribute('y', H - 10);
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('font-size', '10.5');
    lbl.setAttribute('fill', '#52665E');
    lbl.textContent = m === 0 ? 'Now' : m < 12 ? `${m}m` : `${(m / 12).toFixed(m % 12 === 0 ? 0 : 1)}y`;
    svg.appendChild(lbl);
  }

  // Minimums-only line (dashed gray)
  const basePath = document.createElementNS(svgNS, 'path');
  basePath.setAttribute(
    'd',
    baseTimeline.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(b)}`).join(' ')
  );
  basePath.setAttribute('fill', 'none');
  basePath.setAttribute('stroke', '#9BA8A1');
  basePath.setAttribute('stroke-width', '2.2');
  basePath.setAttribute('stroke-dasharray', '5 4');
  svg.appendChild(basePath);

  // Strategy area fill
  const areaD = [
    ...stratTimeline.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(b)}`),
    `L ${xScale(stratTimeline.length - 1)} ${yScale(0)}`,
    `L ${xScale(0)} ${yScale(0)} Z`,
  ].join(' ');
  const area = document.createElementNS(svgNS, 'path');
  area.setAttribute('d', areaD);
  area.setAttribute('fill', '#1B7A54');
  area.setAttribute('opacity', '0.14');
  svg.appendChild(area);

  // Strategy line
  const stratPath = document.createElementNS(svgNS, 'path');
  stratPath.setAttribute(
    'd',
    stratTimeline.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(b)}`).join(' ')
  );
  stratPath.setAttribute('fill', 'none');
  stratPath.setAttribute('stroke', '#1B7A54');
  stratPath.setAttribute('stroke-width', '2.8');
  svg.appendChild(stratPath);

  // Interactive invisible hover points every few months
  const step = Math.max(1, Math.floor(stratTimeline.length / 20));
  for (let i = 0; i < stratTimeline.length; i += step) {
    const cx = xScale(i);
    const cy = yScale(stratTimeline[i]);
    const hit = document.createElementNS(svgNS, 'circle');
    hit.setAttribute('cx', cx);
    hit.setAttribute('cy', cy);
    hit.setAttribute('r', '7');
    hit.setAttribute('fill', 'transparent');
    hit.style.cursor = 'pointer';
    const baseVal = baseTimeline[i] ?? 0;
    bindTooltip(
      hit,
      i === 0 ? 'Today' : `Month ${i}`,
      `Your Plan: ${fmtMoney(stratTimeline[i])}<br>Minimums Only: ${fmtMoney(baseVal)}`
    );
    svg.appendChild(hit);
  }

  // Debt-free marker dot
  const endIdx = stratTimeline.length - 1;
  const endDot = document.createElementNS(svgNS, 'circle');
  endDot.setAttribute('cx', xScale(endIdx));
  endDot.setAttribute('cy', yScale(stratTimeline[endIdx]));
  endDot.setAttribute('r', '5');
  endDot.setAttribute('fill', '#0B3D2E');
  endDot.setAttribute('stroke', '#FFFFFF');
  endDot.setAttribute('stroke-width', '2');
  bindTooltip(endDot, 'Projected Payoff Point', `Month ${endIdx} — Balance: ${fmtMoney(stratTimeline[endIdx])}`);
  svg.appendChild(endDot);

  container.innerHTML = '';
  container.appendChild(svg);
}

/* ==================== 5. 6-MONTH SPENDING & CASH FORECAST CHART ==================== */
function renderMonthlyForecastChart(container, months) {
  if (!container) return;
  if (!months.length) {
    container.innerHTML = `<div class="empty-state"><strong>No forecast data yet</strong><p>Add recurring bills or income targets to predict future months.</p></div>`;
    return;
  }

  const W = 680;
  const H = 260;
  const pad = { top: 20, right: 56, bottom: 36, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxBar = Math.max(500, ...months.flatMap((m) => [m.income, m.fixed + m.debt + m.variable]));
  const maxStepRaw = maxBar / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(maxStepRaw)));
  const norm = maxStepRaw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const yMax = Math.ceil((maxBar * 1.08) / step) * step;
  const yScale = (v) => pad.top + ((yMax - v) / yMax) * plotH;

  const cashVals = months.map((m) => m.projectedCash);
  const cMin = Math.min(0, ...cashVals);
  const cMax = Math.max(100, ...cashVals) * 1.08;
  const cRange = Math.max(100, cMax - cMin);
  const cScale = (v) => pad.top + ((cMax - v) / cRange) * plotH;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  // Left grid + labels (monthly dollars)
  for (let v = 0; v <= yMax + 0.01; v += step) {
    const y = yScale(v);
    const gl = document.createElementNS(svgNS, 'line');
    gl.setAttribute('x1', pad.left);
    gl.setAttribute('x2', W - pad.right);
    gl.setAttribute('y1', y);
    gl.setAttribute('y2', y);
    gl.setAttribute('stroke', v === 0 ? '#9FB1A8' : '#EBF0EC');
    svg.appendChild(gl);

    const lbl = document.createElementNS(svgNS, 'text');
    lbl.setAttribute('x', pad.left - 8);
    lbl.setAttribute('y', y + 4);
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('font-size', '10.5');
    lbl.setAttribute('fill', '#788B83');
    lbl.textContent = fmtCompactMoney(v);
    svg.appendChild(lbl);
  }

  // Right labels (projected cumulative cash)
  for (let i = 0; i <= 2; i++) {
    const cv = cMin + (cRange / 2) * i;
    const y = cScale(cv);
    const rlbl = document.createElementNS(svgNS, 'text');
    rlbl.setAttribute('x', W - pad.right + 8);
    rlbl.setAttribute('y', y + 4);
    rlbl.setAttribute('font-size', '10');
    rlbl.setAttribute('fill', '#156343');
    rlbl.setAttribute('font-weight', '600');
    rlbl.textContent = fmtCompactMoney(cv);
    svg.appendChild(rlbl);
  }

  const slotW = plotW / months.length;
  const barW = Math.min(24, Math.max(12, (slotW - 22) / 2));
  const linePts = [];

  months.forEach((m, idx) => {
    const cx = pad.left + slotW * idx + slotW / 2;
    const bx1 = cx - barW - 2;
    const bx2 = cx + 2;
    const totalOut = m.fixed + m.debt + m.variable;

    const tip = `
      Expected Income: ${fmtMoney(m.income)}<br>
      Fixed Bills &amp; Subs: ${fmtMoney(m.fixed)}<br>
      Debt Payments: ${fmtMoney(m.debt)}<br>
      Planned Variable: ${fmtMoney(m.variable)}<br>
      <strong>Monthly Net: ${m.net >= 0 ? '+' : ''}${fmtMoney(m.net)}</strong><br>
      Est. Cash Balance: ${fmtMoney(m.projectedCash)}
    `;

    // Income bar
    const incH = Math.max(0, yScale(0) - yScale(m.income));
    const incRect = document.createElementNS(svgNS, 'rect');
    incRect.setAttribute('x', bx1);
    incRect.setAttribute('y', yScale(m.income));
    incRect.setAttribute('width', barW);
    incRect.setAttribute('height', incH);
    incRect.setAttribute('rx', '3');
    incRect.setAttribute('fill', '#1B7A54');
    bindTooltip(incRect, m.label, tip);
    svg.appendChild(incRect);

    // Stacked outflow bar (Fixed + Debt + Variable)
    let cursor = 0;
    [
      { val: m.fixed, color: '#2F6690' },
      { val: m.debt, color: '#B84A39' },
      { val: m.variable, color: '#C98A2C' },
    ].forEach((seg) => {
      if (seg.val <= 0) return;
      const topY = yScale(cursor + seg.val);
      const botY = yScale(cursor);
      const r = document.createElementNS(svgNS, 'rect');
      r.setAttribute('x', bx2);
      r.setAttribute('y', topY);
      r.setAttribute('width', barW);
      r.setAttribute('height', Math.max(1, botY - topY));
      r.setAttribute('rx', cursor + seg.val === totalOut ? '3' : '0');
      r.setAttribute('fill', seg.color);
      bindTooltip(r, m.label, tip);
      svg.appendChild(r);
      cursor += seg.val;
    });

    linePts.push({ x: cx, y: cScale(m.projectedCash), m, tip });

    const xl = document.createElementNS(svgNS, 'text');
    xl.setAttribute('x', cx);
    xl.setAttribute('y', H - 12);
    xl.setAttribute('text-anchor', 'middle');
    xl.setAttribute('font-size', '11');
    xl.setAttribute('font-weight', '600');
    xl.setAttribute('fill', '#52665E');
    xl.textContent = m.shortLabel;
    svg.appendChild(xl);
  });

  // Cumulative cash line
  if (linePts.length > 1) {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', linePts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' '));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#0B3D2E');
    path.setAttribute('stroke-width', '2.5');
    svg.appendChild(path);
  }
  linePts.forEach((p) => {
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    dot.setAttribute('r', '4');
    dot.setAttribute('fill', '#FFFFFF');
    dot.setAttribute('stroke', '#0B3D2E');
    dot.setAttribute('stroke-width', '2.2');
    bindTooltip(dot, `${p.m.label} · Projected Cash`, p.tip);
    svg.appendChild(dot);
  });

  container.innerHTML = '';
  container.appendChild(svg);
}
