const KEY = 'rentflow-v1';
const GUIDE = {
    2026: 2.1,
    2027: 1.9
};
const CATS = ['Advertising', 'Insurance', 'Mortgage interest', 'Office expenses', 'Professional fees', 'Management fees', 'Repairs and maintenance', 'Property taxes', 'Travel', 'Utilities', 'Other'];
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const day = s => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d)
};
const now = new Date(),
    TODAY = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    MONTH = iso(TODAY).slice(0, 7);
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmt = d => (typeof d === 'string' ? day(d) : d).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
});
const money = n => new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD'
}).format(n);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Math.random().toString(36).slice(2, 8);
const monthName = m => day(m + '-01').toLocaleDateString('en-CA', {
    month: 'long',
    year: 'numeric'
});
const monthsBack = n => iso(new Date(TODAY.getFullYear(), TODAY.getMonth() - n, 1)).slice(0, 7);

function seed() {
    const T = (id, name, unit, rent, start, exempt) => ({
        id,
        name,
        unit,
        rent,
        start,
        lastIncrease: '',
        deposit: rent,
        exempt
    });
    const tenants = [T('a', 'Priya S.', '12 Example Ave, Unit 1', 1850, '2025-03-01', false), T('b', 'Marcus L.', '12 Example Ave, Unit 2', 2100, '2026-06-01', false), T('c', 'Dana K.', '48 Sample St, Main floor', 2650, '2024-09-01', false), T('d', 'Omar H.', '7 Demo Cres, Condo 1204', 2400, '2026-01-01', true)];
    const payments = [];
    for (let i = 5; i >= 0; i--)
        for (const t of tenants) {
            const m = monthsBack(i);
            if (m < t.start.slice(0, 7)) continue;
            if (i === 0 && (t.id === 'b' || t.id === 'd')) continue;
            payments.push({
                id: uid(),
                tid: t.id,
                month: m,
                amount: t.rent,
                date: m + '-01',
                status: 'paid'
            })
        }
    return {
        example: true,
        tenants,
        payments,
        requests: [{
            id: uid(),
            tid: 'b',
            text: 'Kitchen tap is leaking under the sink.',
            date: iso(add(TODAY, -2)),
            status: 'open',
            replies: []
        }],
        expenses: [{
            id: uid(),
            date: monthsBack(3) + '-08',
            cat: 'Repairs and maintenance',
            desc: 'Furnace service',
            amount: 240
        }, {
            id: uid(),
            date: monthsBack(2) + '-15',
            cat: 'Insurance',
            desc: 'Landlord policy',
            amount: 1320
        }],
        reminders: []
    };
}
let S;
try {
    S = JSON.parse(localStorage.getItem(KEY))
} catch (e) {}
if (!S || !S.tenants) S = seed();
const save = () => {
    try {
        localStorage.setItem(KEY, JSON.stringify(S))
    } catch (e) {}
};
let view = 'overview',
    who = null,
    ledger = MONTH,
    year = now.getFullYear(),
    confirmClear = false;

const ten = id => S.tenants.find(t => t.id === id);
const pay = (tid, m) => S.payments.find(p => p.tid === tid && p.month === m);

function status(t, m) {
    const p = pay(t.id, m);
    if (p) return p.status === 'paid' ? ['Paid', 'ok'] : ['Tenant says sent', 'warn'];
    if (m < MONTH || (m === MONTH && TODAY.getDate() > 1)) return ['Late', 'bad'];
    return ['Due ' + fmt(m + '-01'), 'warn'];
}
const tag = ([a, c]) => `<span class="tag ${c}">${a}</span>`;
const active = m => S.tenants.filter(t => t.start.slice(0, 7) <= m);

function increase(t) {
    const base = day(t.lastIncrease || t.start);
    const anniv = new Date(base.getFullYear() + 1, base.getMonth(), base.getDate());
    let eff = new Date(Math.max(anniv, add(TODAY, 90)));
    if (eff.getDate() !== 1) eff = new Date(eff.getFullYear(), eff.getMonth() + 1, 1);
    const g = GUIDE[eff.getFullYear()];
    return {
        eff,
        by: add(eff, -90),
        g,
        form: t.exempt ? 'N2' : 'N1',
        next: !t.exempt && g ? Math.round(t.rent * (100 + g)) / 100 : null
    };
}

function deadlines() {
    const out = [{
        d: '2027-03-01',
        t: 'Toronto interim property tax, instalment 1',
        s: 'Regular instalment schedule. Pre-authorized plans differ.'
    }, {
        d: '2027-04-01',
        t: 'Toronto interim property tax, instalment 2',
        s: 'Regular instalment schedule'
    }, {
        d: '2027-05-03',
        t: 'Toronto interim property tax, instalment 3',
        s: 'Regular instalment schedule'
    }, {
        d: '2027-04-30',
        t: 'Vacant Home Tax declaration for 2026',
        s: 'Every Toronto residential property, including occupied ones'
    }, {
        d: '2027-04-30',
        t: 'Personal tax return with rental income (T776)',
        s: 'Self-employed filers have until June 15, but any balance is still due April 30'
    }];
    for (const t of S.tenants) {
        const i = increase(t);
        out.push({
            d: iso(i.by),
            t: `Last day to hand ${t.name} an ${i.form}`,
            s: `For an increase on ${fmt(i.eff)}. Mail at least 5 days earlier.`
        })
    }
    for (const r of S.reminders) out.push({
        d: r.date,
        t: r.text,
        s: 'Your reminder',
        id: r.id
    });
    return out.filter(x => day(x.d) >= TODAY).sort((a, b) => a.d.localeCompare(b.d));
}
const dlRow = x => {
    const n = Math.round((day(x.d) - TODAY) / 864e5);
    return `<div class="row"><div>${esc(x.t)}<div class="sub">${esc(x.s)}</div></div><div class="acts"><span class="num">${fmt(x.d)}</span><span class="tag ${n<=14?'bad':n<=45?'warn':'ok'}">${n?'in '+n+' days':'today'}</span>${x.id?`<button data-act="delRem" data-id="${x.id}">Remove</button>`:''}</div></div>`
};
const list = (rows, empty) => `<div class="list">${rows.length?rows.join(''):`<div class="row sub">${empty}</div>`}</div>`;
const field = (label, name, type = 'text', extra = '') => `<label>${label}<input id="f-${name}" name="${name}" type="${type}" ${extra} required></label>`;

function reqRow(r, landlord) {
    const t = ten(r.tid);
    return `<div class="row"><div>${esc(r.text)}<div class="sub">${esc(t.name)} · ${esc(t.unit)} · ${fmt(r.date)}</div>${r.replies.map(x=>`<div class="sub"><b>${x.from}:</b> ${esc(x.text)}</div>`).join('')}
  <form data-form="reply" data-id="${r.id}" class="acts" style="margin-top:6px"><input id="r-${r.id}" name="text" placeholder="Reply" aria-label="Reply" required style="flex:1;width:auto;min-width:0"><button>Send</button></form></div>
  <div class="acts">${tag(r.status==='open'?['Open','warn']:['Done','ok'])}${landlord?`<button data-act="toggle" data-id="${r.id}">${r.status==='open'?'Mark done':'Reopen'}</button>`:''}</div></div>`;
}
const V = {
    overview() {
        const a = active(MONTH),
            due = a.reduce((s, t) => s + t.rent, 0),
            got = a.reduce((s, t) => {
                const p = pay(t.id, MONTH);
                return s + (p && p.status === 'paid' ? p.amount : 0)
            }, 0);
        const todo = a.filter(t => status(t, MONTH)[0] !== 'Paid');
        return `<h1>${monthName(MONTH)}</h1><div class="stats">
  <div class="stat"><span>Rent received</span><strong>${money(got)}</strong><span>of ${money(due)}</span></div>
  <div class="stat"><span>Outstanding</span><strong class="${due-got>0?'bad':'ok'}">${money(due-got)}</strong><span>${todo.length} tenant${todo.length===1?'':'s'}</span></div>
  <div class="stat"><span>Open requests</span><strong>${S.requests.filter(r=>r.status==='open').length}</strong></div></div>
  <h2>Needs your attention</h2>${list(todo.map(rentRow(MONTH)).concat(S.requests.filter(r=>r.status==='open').map(r=>`<div class="row"><div>${esc(r.text)}<div class="sub">${esc(ten(r.tid).name)}</div></div><button data-act="go" data-id="requests">Open</button></div>`)),'All caught up.')}
  <h2>Coming up</h2>${list(deadlines().slice(0,4).map(dlRow),'Nothing scheduled.')}`;
    },
    rent() {
        const months = [...Array(12)].map((_, i) => monthsBack(i));
        return `<h1>Rent</h1><label style="max-width:220px;margin-bottom:10px">Month<select id="month">${months.map(m=>`<option value="${m}" ${m===ledger?'selected':''}>${monthName(m)}</option>`).join('')}</select></label>${list(active(ledger).map(rentRow(ledger)),'No tenancies that month.')}<p class="sub">Rentflow records payments such as e-transfers. It does not move money. Due dates assume the 1st of the month.</p>`;
    },
    tenants() {
        return `<h1>Tenants</h1>${list(S.tenants.map(t=>{const i=increase(t);return`<div class="row"><div><b>${esc(t.name)}</b><div class="sub">${esc(t.unit)} · since ${fmt(t.start)}</div>
  <div class="sub">Next increase can start ${fmt(i.eff)}: ${t.exempt?'no guideline cap (N2)':i.g?`up to ${money(i.next)} (${i.g}%, N1)`:'guideline for that year not in this app yet'}</div>
  <div class="sub">Last month's deposit ${money(t.deposit)}. Yearly interest at 2027 guideline: ${money(t.deposit*GUIDE[2027]/100)}</div></div>
  <div class="acts"><span class="num">${money(t.rent)}/mo</span><button data-act="as" data-id="${t.id}">See their view</button></div></div>`}),'Add your first tenant below.')}
  <h2>Add a tenant</h2><form class="box" data-form="tenant">${field('Name','name')}${field('Address and unit','unit')}${field('Monthly rent','rent','number','min="1" step="0.01"')}${field('Lease start','start','date')}
  <label>Last increase (optional)<input id="f-last" name="last" type="date"></label>${field("Last month's deposit",'deposit','number','min="0" step="0.01"')}
  <label>First lived in after Nov 15, 2018?<select id="f-ex" name="exempt"><option value="">No</option><option value="1">Yes, exempt from cap</option></select></label><button class="pri">Add tenant</button></form>`;
    },
    requests() {
        return `<h1>Requests</h1>${list([...S.requests].sort((a,b)=>(a.status==='done')-(b.status==='done')||b.date.localeCompare(a.date)).map(r=>reqRow(r,true)),'No requests from tenants.')}`;
    },
    reminders() {
        return `<h1>Deadlines</h1>${list(deadlines().map(dlRow),'Nothing scheduled.')}<p class="sub">Rules checked Dec 22, 2026. Confirm dates on your bill and on toronto.ca and ontario.ca. The 2027 final property tax dates are not included.</p>
  <h2>Add a reminder</h2><form class="box" data-form="reminder">${field('What','text')}${field('Date','date','date',`min="${iso(TODAY)}"`)}<button class="pri">Add reminder</button></form>`;
    },
    tax() {
        const inc = S.payments.filter(p => p.status === 'paid' && p.date.startsWith(year)),
            ex = S.expenses.filter(e => e.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date));
        const I = inc.reduce((s, p) => s + p.amount, 0),
            E = ex.reduce((s, e) => s + e.amount, 0),
            by = {};
        ex.forEach(e => by[e.cat] = (by[e.cat] || 0) + e.amount);
        return `<h1>Tax records</h1><label style="max-width:220px;margin-bottom:10px">Year<select id="year">${[0,1,2].map(i=>now.getFullYear()-i).map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}</select></label>
  <div class="stats"><div class="stat"><span>Rent received</span><strong>${money(I)}</strong></div><div class="stat"><span>Expenses</span><strong>${money(E)}</strong></div><div class="stat"><span>Net before adjustments</span><strong>${money(I-E)}</strong></div></div>
  <h2>By category</h2>${list(Object.entries(by).map(([c,v])=>`<div class="row"><div>${c}</div><span class="num">${money(v)}</span></div>`),'No expenses this year.')}
  <h2>Expenses</h2>${list(ex.map(e=>`<div class="row"><div>${esc(e.desc)}<div class="sub">${e.cat} · ${fmt(e.date)}</div></div><div class="acts"><span class="num">${money(e.amount)}</span><button data-act="delExp" data-id="${e.id}">Remove</button></div></div>`),'No expenses this year.')}
  <h2>Add an expense</h2><form class="box" data-form="expense">${field('Description','desc')}<label>Category<select id="f-cat" name="cat">${CATS.map(c=>`<option>${c}</option>`).join('')}</select></label>${field('Amount','amount','number','min="0.01" step="0.01"')}${field('Date','date','date')}<button class="pri">Add expense</button></form>
  <p class="sub">A record for you or your accountant, not a filed form. Mortgage principal is not an expense, and large improvements are treated differently.</p><button data-act="csv">Copy as CSV</button><textarea id="csv" rows="6" hidden aria-label="CSV"></textarea>`;
    }
};
const rentRow = m => t => {
    const s = status(t, m),
        p = pay(t.id, m);
    return `<div class="row"><div><b>${esc(t.name)}</b><div class="sub">${esc(t.unit)}</div></div><div class="acts"><span class="num">${money(t.rent)}</span>${tag(s)}${s[0]==='Paid'?`<button data-act="unpay" data-id="${t.id}" data-m="${m}">Undo</button>`:`<button class="pri" data-act="paid" data-id="${t.id}" data-m="${m}">${p?'Confirm received':'Mark paid'}</button>${p?'':`<button data-act="nudge" data-id="${t.id}" data-m="${m}">Copy reminder</button>`}`}</div></div>`
};

function tenantView(t) {
    const s = status(t, MONTH);
    return `<h1>Hi ${esc(t.name.split(' ')[0])}</h1><div class="sub" style="margin-bottom:10px">${esc(t.unit)}</div>
  ${list([`<div class="row"><div>${monthName(MONTH)} rent<div class="sub">${money(t.rent)}</div></div><div class="acts">${tag(s)}${pay(t.id,MONTH)?'':`<button class="pri" data-act="sent" data-id="${t.id}">I sent my rent</button>`}</div></div>`],'')}
  <h2>Ask for a repair or send a message</h2><form class="box" data-form="request" data-id="${t.id}"><label style="grid-column:1/-1">Message<textarea id="f-msg" name="text" rows="3" required></textarea></label><button class="pri">Send to landlord</button></form>
  <h2>Your requests</h2>${list(S.requests.filter(r=>r.tid===t.id).map(r=>reqRow(r,false)),'Nothing sent yet.')}`;
}
const TABS = [
    ['overview', 'Overview'],
    ['rent', 'Rent'],
    ['tenants', 'Tenants'],
    ['requests', 'Requests'],
    ['reminders', 'Deadlines'],
    ['tax', 'Tax records']
];
const $ = id => document.getElementById(id);

function render() {
    const t = ten(who);
    if (who && who !== 'landlord' && !t) who = null;
    const home = !who;
    for (const id of ['top', 'note', 'shell']) $(id).hidden = home;
    $('landing').hidden = !home;
    if (home) {
        $('choose').innerHTML = `<div class="pick"><h2>Landlord</h2><p class="sub">Track rent, requests, deadlines and tax records.</p><button class="pri" data-act="as" data-id="landlord">Continue as landlord</button></div>
  <div class="pick"><h2>Tenant</h2><p class="sub">Report rent sent and ask for repairs.</p>${S.tenants.length?`<select id="tpick" aria-label="Which tenant">${S.tenants.map(x=>`<option value="${x.id}">${esc(x.name)}, ${esc(x.unit)}</option>`).join('')}</select><button class="pri" data-act="tenant">Continue as tenant</button>`:`<p class="sub">No tenants yet. Add one from the landlord view.</p>`}</div>
  <p class="sub" style="grid-column:1/-1">Prototype${S.example?' with example people and addresses':''}. Data stays in this browser only.</p>`;
        return
    }
    $('note').innerHTML = `<div class="note"><span>Prototype. ${S.example?'The people and addresses are examples. ':''}Data stays in this browser only.</span><button data-act="clear">${confirmClear?'Click again to erase everything':S.example?'Clear examples':'Erase all data'}</button></div>`;
    $('nav').hidden = !!t;
    document.querySelector('.shell').style.gridTemplateColumns = t ? 'minmax(0,1fr)' : '';
    $('nav').innerHTML = TABS.map(([k, l]) => `<button data-act="go" data-id="${k}" aria-current="${k===view}">${l}</button>`).join('');
    $('main').innerHTML = t ? tenantView(t) : V[view]();
}
async function copy(text, btn) {
    try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied'
    } catch (e) {
        const a = $('csv') || btn.parentElement.appendChild(document.createElement('textarea'));
        a.hidden = false;
        a.value = text;
        a.select();
        btn.textContent = 'Select and copy'
    }
}
document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const {
        act,
        id,
        m
    } = b.dataset;
    if (act !== 'clear') confirmClear = false;
    if (act === 'go') {
        view = id
    } else if (act === 'as') {
        who = id;
        view = 'overview';
        scrollTo(0, 0)
    } else if (act === 'tenant') {
        who = $('tpick').value;
        scrollTo(0, 0)
    } else if (act === 'home') {
        who = null;
        scrollTo(0, 0)
    } else if (act === 'paid') {
        const p = pay(id, m);
        if (p) {
            p.status = 'paid';
            p.date = iso(TODAY)
        } else S.payments.push({
            id: uid(),
            tid: id,
            month: m,
            amount: ten(id).rent,
            date: iso(TODAY),
            status: 'paid'
        })
    } else if (act === 'unpay') {
        S.payments = S.payments.filter(p => !(p.tid === id && p.month === m))
    } else if (act === 'sent') {
        S.payments.push({
            id: uid(),
            tid: id,
            month: MONTH,
            amount: ten(id).rent,
            date: iso(TODAY),
            status: 'sent'
        })
    } else if (act === 'toggle') {
        const r = S.requests.find(x => x.id === id);
        r.status = r.status === 'open' ? 'done' : 'open'
    } else if (act === 'delExp') {
        S.expenses = S.expenses.filter(x => x.id !== id)
    } else if (act === 'delRem') {
        S.reminders = S.reminders.filter(x => x.id !== id)
    } else if (act === 'nudge') {
        const t = ten(id);
        return copy(`Hi ${t.name.split(' ')[0]}, a reminder that ${monthName(m)} rent of ${money(t.rent)} for ${t.unit} hasn't been recorded yet. If you've already sent it, please let me know the date. Thank you.`, b)
    } else if (act === 'csv') {
        const q = v => {
            v = String(v);
            if (/^[=+\-@]/.test(v)) v = "'" + v;
            return '"' + v.replace(/"/g, '""') + '"'
        };
        const rows = [
            ['Date', 'Type', 'Category', 'Description', 'Amount']
        ];
        S.payments.filter(p => p.status === 'paid' && p.date.startsWith(year)).forEach(p => rows.push([p.date, 'Income', 'Rent', ten(p.tid).name + ' ' + p.month, p.amount]));
        S.expenses.filter(x => x.date.startsWith(year)).forEach(x => rows.push([x.date, 'Expense', x.cat, x.desc, x.amount]));
        return copy(rows.map(r => r.map(q).join(',')).join('\n'), b)
    } else if (act === 'clear') {
        if (!confirmClear) {
            confirmClear = true;
            return render()
        }
        confirmClear = false;
        S = {
            example: false,
            tenants: [],
            payments: [],
            requests: [],
            expenses: [],
            reminders: []
        };
        who = 'landlord';
        view = 'tenants'
    }
    save();
    render();
});
document.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target,
        d = Object.fromEntries(new FormData(f)),
        k = f.dataset.form;
    if (k === 'tenant') S.tenants.push({
        id: uid(),
        name: d.name.trim(),
        unit: d.unit.trim(),
        rent: +d.rent,
        start: d.start,
        lastIncrease: d.last,
        deposit: +d.deposit,
        exempt: !!d.exempt
    });
    if (k === 'expense') {
        S.expenses.push({
            id: uid(),
            date: d.date,
            cat: d.cat,
            desc: d.desc,
            amount: +d.amount
        });
        year = +d.date.slice(0, 4)
    }
    if (k === 'reminder') S.reminders.push({
        id: uid(),
        date: d.date,
        text: d.text
    });
    if (k === 'request') S.requests.push({
        id: uid(),
        tid: f.dataset.id,
        text: d.text,
        date: iso(TODAY),
        status: 'open',
        replies: []
    });
    if (k === 'reply') S.requests.find(r => r.id === f.dataset.id).replies.push({
        from: who === 'landlord' ? 'Landlord' : 'Tenant',
        text: d.text
    });
    save();
    render();
});
document.addEventListener('change', e => {
    const {
        id,
        value
    } = e.target;
    if (id === 'month') ledger = value;
    else if (id === 'year') year = +value;
    else return;
    render();
});
render();