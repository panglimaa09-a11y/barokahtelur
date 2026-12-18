// Nota Utang Piutang — tampilan meniru persis Nota Barokah (18 Des 2026)
// Hitam-emas, DATA PENJUALAN / DAFTAR BARANG / PEMBAYARAN, preview nota
// kertas di kanan, RIWAYAT NOTA tabel di bawah. Data: debts_receivables +
// debt_payments (items jsonb + address). PDF per nota/rekap + kirim WA.
(function(){
  'use strict';
  if(window.__barokahNotaUtang) return;
  window.__barokahNotaUtang = true;
  const SB=()=>window.barokahSupabase;
  const $=id=>document.getElementById(id);
  const esc=v=>String(v==null?'':v).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#039;'}[c]));
  const fmt=n=>'Rp '+Number(n||0).toLocaleString('id-ID');
  const today=()=>new Date().toISOString().slice(0,10);
  const digits=v=>String(v??'').replace(/\D/g,'');
  const money=v=>Number(digits(v))||0;
  const ribuan=v=>{const d=digits(v);return d?Number(d).toLocaleString('id-ID'):'';};
  const ddmmyyyy=d=>{if(!d)return '';const p=String(d).slice(0,10).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:d;};
  const longDate=d=>{try{return new Date(d+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});}catch(e){return d;}};
  let rows=[],payments={},search='',editId=null;

  async function user(){const sb=SB();if(!sb)throw new Error('Supabase belum siap.');const {data,error}=await sb.auth.getUser();if(error)throw error;if(!data.user)throw new Error('Sesi login tidak aktif.');return data.user;}
  async function isAdmin(){try{const r=await SB().rpc('is_admin');return !r.error&&r.data===true;}catch(e){return false;}}
  function changed(){document.dispatchEvent(new CustomEvent('barokah:debt-changed'));}
  const balance=r=>Math.max(0,Number(r.total_amount||0)-Number(r.paid_amount||0));
  const isLunas=r=>Number(r.total_amount||0)>0&&balance(r)<=0;
  function itemsOf(r){
    if(Array.isArray(r.items)&&r.items.length)return r.items;
    return [{name:r.note||'Telur',qty:Number(r.quantity||1),unit:r.unit||'Ikat',price:r.quantity?Math.round(Number(r.total_amount||0)/Number(r.quantity)):Number(r.total_amount||0)}];
  }
  const badge=r=>'<span class="nb-badge '+(isLunas(r)?'nb-lunas':'nb-belum')+'">'+(isLunas(r)?'LUNAS':'BELUM LUNAS')+'</span>';

  function styles(){
    if($('notaBarokahCss'))return;
    const s=document.createElement('style');s.id='notaBarokahCss';
    s.textContent=`
    #page-debt{--nb-black:#080a0d;--nb-gold:#f4b51b;--nb-bg:#f5f6f8;--nb-line:#e4e6ea;--nb-text:#15181d;--nb-muted:#707782;--nb-green:#1f9d55;--nb-red:#e53935;font-family:Inter,system-ui,sans-serif;color:var(--nb-text)}
    .nb-head{background:var(--nb-black);border-radius:12px;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
    .nb-brand{color:#f6c43a;font-size:21px;font-weight:900;letter-spacing:.5px}
    .nb-sub{color:#fff;font-size:12px}
    .nb-head-actions{display:flex;gap:10px;flex-wrap:wrap}
    .nb-btn{border-radius:9px;padding:11px 16px;font-weight:800;display:inline-flex;gap:8px;align-items:center;cursor:pointer;border:1px solid transparent;font-size:13px}
    .nb-btn-gold{background:linear-gradient(135deg,#f2ad11,#f7c52e);color:#111}
    .nb-btn-dark{background:#0b0d10;color:#fff;border-color:#62656a}
    .nb-btn-light{background:#fff;border-color:#dfe2e7;color:#252a30}
    .nb-btn-red{background:#e53935;color:#fff}
    .nb-main{display:grid;grid-template-columns:minmax(470px,1fr) minmax(500px,1fr);gap:16px;margin-top:16px;align-items:start}
    .nb-card{background:#fff;border:1px solid var(--nb-line);border-radius:12px;padding:18px;margin-bottom:14px;box-shadow:0 2px 10px #1219260a}
    .nb-card-title{font-size:14px;font-weight:900;margin:0 0 14px;display:flex;align-items:center;gap:8px;letter-spacing:.3px}
    .nb-card-title .nb-ico{color:#d79500;font-size:16px;width:20px;text-align:center}
    .nb-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .nb-field label{display:block;font-size:12px;font-weight:700;margin-bottom:6px}
    .nb-field input,.nb-field select{height:36px;border:1px solid #dfe2e7;border-radius:8px;padding:0 11px;background:#fafafa;width:100%;box-sizing:border-box}
    .nb-field.full{grid-column:1/-1}
    #nuRef{background:#f0f4f8;color:#555;border-color:#ddd;font-weight:700}
    .nb-table-wrap{border:1px solid var(--nb-line);border-radius:8px;overflow:hidden}
    .nb-thead{display:grid;gap:7px;background:#f8f9fa;font-size:10px;font-weight:900;padding:8px}
    .nb-item{display:grid;grid-template-columns:1.3fr .55fr .75fr .9fr 1fr 40px;gap:7px;padding:6px 8px;align-items:center}
    .nb-thead.items{grid-template-columns:1.3fr .55fr .75fr .9fr 1fr 40px}
    .nb-item input{height:32px;border:1px solid #dfe2e7;border-radius:7px;padding:0 8px;font-size:11px;width:100%;box-sizing:border-box;background:#fafafa}
    .nb-it-sub{font-size:11px;font-weight:700}
    .nb-icon-btn{width:31px;height:31px;background:#fff;border:1px solid #ddd;color:var(--nb-red);border-radius:7px;cursor:pointer}
    .nb-summary{margin-top:10px;border:1px solid #e5e7eb;border-radius:8px;padding:8px;background:#fcfcfc}
    .nb-sum-row{display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:5px 7px}
    .nb-sum-row.total{font-weight:900;font-size:14px}
    .nb-green{color:var(--nb-green);font-weight:800}.nb-red{color:var(--nb-red);font-weight:800}
    .nb-badge{display:inline-block;padding:3px 10px;border-radius:6px;font-size:10px;font-weight:900}
    .nb-belum{background:#f7d56e;color:#6e5000}.nb-lunas{background:#bfeccf;color:#166534}
    .nb-pay-head{grid-template-columns:30px 105px minmax(150px,1fr) 125px 115px 34px}
    .nb-pay{display:grid;grid-template-columns:30px 105px minmax(150px,1fr) 125px 115px 34px;gap:7px;padding:6px 8px;align-items:center}
    .nb-pay input,.nb-pay select{height:34px;border:1px solid #dfe2e7;border-radius:7px;padding:0 8px;font-size:11px;width:100%;box-sizing:border-box;background:#fafafa}
    .nb-features{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;border-top:1px solid #eee;margin-top:14px;padding-top:12px}
    .nb-feature b{font-size:11px;display:flex;align-items:center;gap:6px}.nb-feature b i{color:#d79500}.nb-feature span{font-size:9px;color:var(--nb-muted)}
    .nb-preview-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
    .nb-preview-head b{font-size:14px;font-weight:900}
    .nb-paper{background:#fff;border:1px dashed #8e9298;border-radius:4px;padding:18px 22px}
    .nb-paper-logo{width:120px;height:120px;border-radius:50%;background:var(--nb-black);color:#f6c43a;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;text-align:center;margin:0 auto 10px;padding:10px;box-sizing:border-box}
    .nb-kop{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px dashed #30343a;padding-bottom:13px}
    .nb-kop-nota{font-size:28px;font-weight:900}
    .nb-kop-meta{font-size:11px;text-align:right}
    .nb-paper{overflow:hidden}.nb-paper table{width:100%;border-collapse:collapse;margin-top:10px;table-layout:fixed}.nb-paper td,.nb-paper th{word-break:break-word}
    .nb-paper th{background:#050505;color:#fff;font-size:10px;padding:7px;text-align:left}
    .nb-paper td{font-size:10px;padding:7px;border-bottom:1px solid #eceef1}
    .nb-paper .r{text-align:right}
    .nb-paper-total{display:flex;justify-content:space-between;font-size:12px;font-weight:800;padding:4px 0}
    .nb-divider{border-top:1px dashed #444;margin:17px 0}
    .nb-paper-foot{margin-top:18px;border-top:1px dashed #444;padding-top:13px;text-align:center;font-size:11px;font-style:italic;font-weight:800}
    .nb-paper-foot small{display:block;font-style:normal;font-weight:500;margin-top:4px}
    .nb-history{margin-top:6px}
    .nb-history-tools{display:flex;gap:10px;align-items:center}
    .nb-history-tools input{height:36px;width:280px;border:1px solid #dfe2e7;border-radius:8px;padding:0 11px;background:#fafafa}
    .nb-hist-wrap{overflow-x:auto}
    .nb-hist{width:100%;min-width:760px;border-collapse:collapse}
    .nb-hist th{background:#f8f9fa;font-size:10px;font-weight:900;padding:8px;text-align:left;border-bottom:1px solid #e2e4e8}
    .nb-hist td{font-size:10px;padding:8px;border-bottom:1px solid #eceef1;white-space:nowrap}
    .nb-hist .nb-act{padding:6px 8px;background:#fff;border:1px solid #dfe2e7;border-radius:7px;cursor:pointer;margin-right:4px}
    .nb-hint{display:none;font-size:10px;color:var(--nb-muted);margin:6px 0}
    .nb-warn{margin-top:12px;padding:13px;border:1px solid #f2cdc9;background:#fff0ee;border-radius:12px;color:#7a271a;font-size:13px}
    @media(max-width:1050px){.nb-main{grid-template-columns:1fr}}
    @media(max-width:720px){.nb-fields{grid-template-columns:1fr}.nb-features{grid-template-columns:repeat(2,1fr)}.nb-hint{display:block}.nb-item{grid-template-columns:1fr 1fr}.nb-thead.items{display:none}.nb-pay{grid-template-columns:30px 1fr 1fr 34px}.nb-pay .nb-pay-date{display:none}.nb-pay-head{display:none}.nb-paper{padding:13px 12px}.nb-brand{font-size:15px}}
    `;
    document.head.appendChild(s);
  }

  function shell(){
    const page=$('page-debt');if(!page)return false;
    page.innerHTML=`
    <div class="nb-head">
      <div><div class="nb-brand">BAROKAH TELUR</div><div class="nb-sub">Sistem Nota Penjualan</div></div>
      <div class="nb-head-actions">
        <button type="button" class="nb-btn nb-btn-dark" id="nuGoHistory"><i class="fa-solid fa-clock-rotate-left"></i>&nbsp; Riwayat Nota</button>
        <button type="button" class="nb-btn nb-btn-gold" id="nuNewNota"><i class="fa-solid fa-circle-plus"></i>&nbsp; Buat Nota Baru</button>
      </div>
    </div>
    <div class="nb-main" style="grid-template-columns:1fr">
      <div id="nuFormCol"></div>
    </div>
    <div class="nb-card nb-history" id="nuHistory"></div>`;
    $('nuGoHistory').onclick=()=>$('nuHistory').scrollIntoView({behavior:'smooth'});
    $('nuNewNota').onclick=()=>{editId=null;renderForm();window.scrollTo({top:0,behavior:'smooth'});};
    renderForm();renderHistory();
    return true;
  }

  function itemRow(it){
    it=it||{name:'',qty:1,unit:'Ikat',price:''};
    return `<div class="nb-item">
      <input class="nu-it-name" value="${esc(it.name)}" placeholder="Barang">
      <input class="nu-it-qty" type="text" inputmode="decimal" value="${esc(it.qty)}">
      <input class="nu-it-unit" list="nuUnitList" value="${esc(it.unit)}" placeholder="Satuan">
      <input class="nu-it-price" type="text" inputmode="numeric" value="${it.price?Number(it.price).toLocaleString('id-ID'):''}" placeholder="Harga">
      <span class="nb-it-sub">Rp 0</span>
      <button type="button" class="nb-icon-btn nu-it-del" title="Hapus"><i class="fa-solid fa-trash"></i></button>
    </div>`;
  }
  function payRow(p,idx){
    p=p||{jenis:idx===0?'DP':'CICILAN',note:idx===0?'DP':'Cicilan '+idx,amount:'',date:today()};
    const opt=v=>`<option value="${v}" ${p.jenis===v?'selected':''}>${v==='DP'?'DP':v==='PEMBAYARAN'?'Pembayaran':'Cicilan'}</option>`;
    return `<div class="nb-pay">
      <b class="nu-pay-no">${idx+1}</b>
      <select class="nu-pay-jenis">${opt('DP')}${opt('PEMBAYARAN')}${opt('CICILAN')}</select>
      <input class="nu-pay-note" value="${esc(p.note)}" placeholder="Keterangan">
      <input class="nu-pay-amount" type="text" inputmode="numeric" value="${p.amount?Number(p.amount).toLocaleString('id-ID'):''}" placeholder="Nominal">
      <input class="nu-pay-date" type="date" value="${esc(p.date||today())}">
      <button type="button" class="nb-icon-btn nu-pay-del" title="Hapus"><i class="fa-solid fa-trash"></i></button>
    </div>`;
  }
  function renderForm(prefill){
    const r=prefill||null;
    const names=[...new Set(rows.map(x=>x.party_name).filter(Boolean))];
    $('nuFormCol').innerHTML=`
    <form id="nuForm">
    <div class="nb-card">
      <h3 class="nb-card-title"><span class="nb-ico"><i class="fa-solid fa-file-invoice"></i></span>DATA PENJUALAN</h3>
      <div class="nb-fields">
        <div class="nb-field"><label>No. Nota</label><input id="nuRef" readonly value="${esc(r?r.reference_no||'':'')}" placeholder="Dibuat otomatis"></div>
        <div class="nb-field"><label>Tanggal</label><input id="nuDate" type="date" value="${esc(r?r.debt_date||today():today())}"></div>
        <div class="nb-field"><label>Jenis</label><select id="nuKind">
          <option value="piutang" ${!r||r.kind==='piutang'?'selected':''}>Piutang</option>
          <option value="utang" ${r&&r.kind==='utang'?'selected':''}>Utang</option></select></div>
        <div class="nb-field"><label>Jatuh Tempo</label><input id="nuDue" type="date" value="${esc(r?r.due_date||'':'')}"></div>
        <div class="nb-field full"><label>Pelanggan</label><input id="nuParty" list="nuPartyList" value="${esc(r?r.party_name||'':'')}" placeholder="Nama pelanggan">
        <datalist id="nuPartyList">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist></div>
        <div class="nb-field"><label>No. WhatsApp</label><input id="nuPhone" value="${esc(r?r.phone||'':'')}" placeholder="08xxxxxxxxxx"></div>
        <div class="nb-field"><label>Alamat</label><input id="nuAddress" value="${esc(r?r.address||'':'')}" placeholder="Alamat"></div>
      </div>
    </div>
    <div class="nb-card">
      <h3 class="nb-card-title"><span class="nb-ico"><i class="fa-solid fa-cart-shopping"></i></span>DAFTAR BARANG</h3>
      <datalist id="nuUnitList">${['Ikat','Lembar','Butir','Papan','Kg','Pcs','Ball','Lusin','Karton','Dus'].map(u=>`<option value="${u}">`).join('')}</datalist>
      <div class="nb-table-wrap">
        <div class="nb-thead items"><span>Barang</span><span>Qty</span><span>Satuan</span><span>Harga</span><span>Total</span><span>Aksi</span></div>
        <div id="nuItems">${(r?itemsOf(r):[null]).map(itemRow).join('')}</div>
      </div>
      <button type="button" class="nb-btn nb-btn-light" id="nuAddItem" style="margin-top:10px"><i class="fa-solid fa-plus"></i>&nbsp; Tambah Barang</button>
      <div class="nb-summary">
        <div class="nb-sum-row total"><span>Total</span><span id="nuSumTotal">Rp 0</span></div>
        <div class="nb-sum-row"><span>Total Dibayar</span><span class="nb-green" id="nuSumPaid">Rp 0</span></div>
        <div class="nb-sum-row"><span>Sisa Tagihan</span><span class="nb-red" id="nuSumDue">Rp 0</span></div>
        <div class="nb-sum-row"><span>Status</span><span id="nuSumStatus" class="nb-badge nb-belum">BELUM LUNAS</span></div>
      </div>
    </div>
    <div class="nb-card">
      <h3 class="nb-card-title"><span class="nb-ico"><i class="fa-solid fa-credit-card"></i></span>PEMBAYARAN</h3>
      <div class="nb-table-wrap">
        <div class="nb-thead nb-pay-head"><span>No</span><span>Jenis</span><span>Keterangan</span><span>Nominal</span><span>Tanggal</span><span>Aksi</span></div>
        <div id="nuPays"></div>
      </div>
      <div style="text-align:right;margin-top:10px"><button type="button" class="nb-btn nb-btn-gold" id="nuAddPay"><i class="fa-solid fa-plus"></i> Tambah Pembayaran</button></div>
      <button type="submit" class="nb-btn nb-btn-gold" style="width:100%;justify-content:center;margin-top:10px"><i class="fa-solid fa-floppy-disk"></i>&nbsp; Simpan Nota ke Riwayat</button>
      <div class="nb-features">
        <div class="nb-feature"><b><i class="fa-solid fa-layer-group"></i> Cicilan Bertahap</b><span>Bisa tambah pembayaran berkali-kali</span></div>
        <div class="nb-feature"><b><i class="fa-solid fa-print"></i> Print Nota</b><span>Cetak nota kapan saja</span></div>
        <div class="nb-feature"><b><i class="fa-solid fa-clock-rotate-left"></i> Riwayat Nota</b><span>Lihat &amp; print ulang nota lama</span></div>
        <div class="nb-feature"><b><i class="fa-solid fa-shield-halved"></i> Aman &amp; Rapi</b><span>Data tersimpan di perangkat</span></div>
      </div>
    </div>
    </form>`;
    const pays=r?(payments[r.id]||[]).map(p=>({jenis:/dp/i.test(p.note||'')?'DP':/cicilan/i.test(p.note||'')?'CICILAN':'PEMBAYARAN',note:p.note||'',amount:p.amount,date:p.payment_date})):[null];
    $('nuPays').innerHTML=(pays.length?pays:[null]).map(payRow).join('');
    $('nuAddItem').onclick=()=>{$('nuItems').insertAdjacentHTML('beforeend',itemRow());bindForm();recalc();};
    $('nuAddPay').onclick=()=>{
      const n=document.querySelectorAll('.nb-pay').length;
      $('nuPays').insertAdjacentHTML('beforeend',payRow(null,n));bindForm();recalc();
    };
    $('nuForm').addEventListener('submit',save);
    bindForm();recalc();
    if(!r)fillRef();
  }
  function bindForm(){
    document.querySelectorAll('#nuForm input,#nuForm select').forEach(el=>{
      el.oninput=el.onchange=()=>{
        if(el.classList.contains('nu-it-price')||el.classList.contains('nu-pay-amount'))el.value=ribuan(el.value);
        recalc();
      };
    });
    document.querySelectorAll('.nu-it-del').forEach(b=>b.onclick=()=>{
      if(document.querySelectorAll('.nb-item').length<=1){alert('Nota minimal punya 1 barang.');return;}
      b.closest('.nb-item').remove();recalc();
    });
    document.querySelectorAll('.nu-pay-del').forEach(b=>b.onclick=()=>{
      if(document.querySelectorAll('.nb-pay').length<=1){alert('Minimal 1 baris pembayaran.');return;}
      b.closest('.nb-pay').remove();
      document.querySelectorAll('.nu-pay-no').forEach((el,i)=>el.textContent=i+1);
      recalc();
    });
  }
  function readItems(){
    return [...document.querySelectorAll('.nb-item')].map(el=>({
      name:el.querySelector('.nu-it-name').value.trim(),
      qty:Number(String(el.querySelector('.nu-it-qty').value).replace(',','.'))||0,
      unit:el.querySelector('.nu-it-unit').value.trim()||'Ikat',
      price:money(el.querySelector('.nu-it-price').value)
    })).filter(x=>x.name&&x.qty>0);
  }
  function readPays(){
    return [...document.querySelectorAll('.nb-pay')].map(el=>({
      jenis:el.querySelector('.nu-pay-jenis').value,
      note:el.querySelector('.nu-pay-note').value.trim(),
      amount:money(el.querySelector('.nu-pay-amount').value),
      date:el.querySelector('.nu-pay-date').value||today()
    })).filter(x=>x.amount>0);
  }
  function formTotals(){
    const items=readItems(),pays=readPays();
    const total=items.reduce((s,x)=>s+Math.round(x.qty*x.price),0);
    const paid=pays.reduce((s,x)=>s+x.amount,0);
    return {items,pays,total,paid,due:Math.max(0,total-paid)};
  }
  function recalc(){
    document.querySelectorAll('.nb-item').forEach(el=>{
      const q=Number(String(el.querySelector('.nu-it-qty').value).replace(',','.'))||0;
      const p=money(el.querySelector('.nu-it-price').value);
      el.querySelector('.nb-it-sub').textContent=fmt(Math.round(q*p));
    });
    const t=formTotals();
    if($('nuSumTotal'))$('nuSumTotal').textContent=fmt(t.total);
    if($('nuSumPaid'))$('nuSumPaid').textContent=fmt(t.paid);
    if($('nuSumDue'))$('nuSumDue').textContent=fmt(t.due);
    const st=$('nuSumStatus');
    if(st){const lunas=t.total>0&&t.due<=0;st.textContent=lunas?'LUNAS':'BELUM LUNAS';st.className='nb-badge '+(lunas?'nb-lunas':'nb-belum');}
  }
  function paperHtml(data){
    const lunas=data.total>0&&data.due<=0;
    return `<div class="nb-paper" id="nuPaper">
      <div class="nb-paper-logo">BAROKAH<br>TELUR</div>
      <div class="nb-kop"><div class="nb-kop-nota">NOTA</div>
        <div class="nb-kop-meta"><b>${esc(data.ref||'-')}</b><br>${esc(longDate(data.date||today()))}</div></div>
      <div style="margin-top:12px"><div style="font-size:11px">Pelanggan</div><b style="font-size:13px">${esc(data.party||'-')}</b></div>
      <table><thead><tr><th style="width:7%">No</th><th style="width:28%">Barang</th><th style="width:10%">Qty</th><th style="width:15%">Satuan</th><th style="width:20%" class="r">Harga</th><th style="width:20%" class="r">Total</th></tr></thead>
      <tbody>${data.items.length?data.items.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.name)}</td><td>${esc(x.qty)}</td><td>${esc(x.unit)}</td><td class="r">${fmt(x.price)}</td><td class="r">${fmt(Math.round(x.qty*x.price))}</td></tr>`).join(''):'<tr><td colspan="6" style="text-align:center;color:#999">Belum ada barang</td></tr>'}</tbody></table>
      <div style="margin-top:10px">
        <div class="nb-paper-total"><span>TOTAL</span><span>${fmt(data.total)}</span></div>
        <div class="nb-paper-total"><span>TOTAL DIBAYAR</span><span style="color:#249052">${fmt(data.paid)}</span></div>
        <div class="nb-paper-total"><span>SISA TAGIHAN</span><span style="color:#e53935">${fmt(data.due)}</span></div>
        <div style="text-align:right;margin-top:6px"><span class="nb-badge ${lunas?'nb-lunas':'nb-belum'}" style="padding:5px 9px">${lunas?'LUNAS':'BELUM LUNAS'}</span></div>
      </div>
      <div class="nb-divider"></div>
      <b style="font-size:12px;font-weight:900">RINCIAN PEMBAYARAN</b>
      <table><thead><tr><th style="width:8%">No</th><th style="width:18%">Jenis</th><th style="width:39%">Keterangan</th><th style="width:20%" class="r">Nominal</th><th style="width:15%">Tanggal</th></tr></thead>
      <tbody>${data.pays.length?data.pays.map((p,i)=>`<tr><td>${i+1}</td><td>${esc(p.jenis)}</td><td>${esc(p.note)}</td><td class="r">${fmt(p.amount)}</td><td>${ddmmyyyy(p.date)}</td></tr>`).join(''):'<tr><td colspan="5" style="text-align:center;color:#999">Belum ada pembayaran</td></tr>'}</tbody></table>
      <div class="nb-paper-foot">—&nbsp; Terima kasih atas kepercayaan Anda &nbsp;—<small>Barang yang sudah dibeli tidak dapat dikembalikan.</small></div>
    </div>`;
  }
  function renderPreview(t){
    t=t||formTotals();
    const el=$('nuPreview');if(!el)return;
    el.innerHTML=paperHtml({ref:$('nuRef')?.value,party:$('nuParty')?.value.trim(),date:$('nuDate')?.value,items:t.items,pays:t.pays,total:t.total,paid:t.paid,due:t.due});
  }
  async function fillRef(){
    try{const r=await SB().rpc('next_invoice_number');if(!r.error&&r.data&&$('nuRef')){$('nuRef').value=r.data;recalc();}}catch(e){}
  }
  async function ownerId(u){
    if(!(await isAdmin()))return u.id;
    const latest=rows.find(r=>r.user_id);
    return latest?latest.user_id:u.id;
  }
  async function save(ev){
    ev.preventDefault();
    try{
      const u=await user();const admin=await isAdmin();
      const party=$('nuParty').value.trim();
      const t=formTotals();
      if(!party||!t.items.length||t.total<=0){alert('Isi nama pelanggan dan minimal 1 barang dengan harga.');return;}
      const kind=$('nuKind').value;
      const payload={
        kind,party_type:kind==='piutang'?'pelanggan':'supplier',party_name:party,
        phone:$('nuPhone').value.trim(),address:$('nuAddress').value.trim(),
        reference_no:$('nuRef').value||'',debt_date:$('nuDate').value||today(),
        due_date:$('nuDue').value||null,total_amount:t.total,paid_amount:Math.min(t.paid,t.total),
        quantity:t.items.reduce((s,x)=>s+x.qty,0),unit:t.items[0].unit,items:t.items,note:''
      };
      let id=editId;
      if(editId){
        let q=SB().from('debts_receivables').update(payload).eq('id',editId);
        if(!admin)q=q.eq('user_id',u.id);
        const {error}=await q;if(error)throw error;
        let pq=SB().from('debt_payments').delete().eq('debt_id',editId);
        if(!admin)pq=pq.eq('user_id',u.id);
        await pq;
      }else{
        payload.user_id=await ownerId(u);
        const {data,error}=await SB().from('debts_receivables').insert(payload).select('*').single();
        if(error)throw error;
        id=data.id;
      }
      for(const p of t.pays){
        await SB().from('debt_payments').insert({debt_id:id,user_id:u.id,payment_date:p.date,amount:p.amount,note:p.note||p.jenis});
      }
      editId=null;
      await load();changed();renderForm();
      alert('Nota berhasil disimpan ke riwayat.');
      $('nuHistory').scrollIntoView({behavior:'smooth'});
    }catch(e){alert('Gagal menyimpan nota: '+(e.message||e));}
  }

  async function load(){
    try{
      const u=await user();let q=SB().from('debts_receivables').select('*');
      if(!(await isAdmin()))q=q.eq('user_id',u.id);
      const {data,error}=await q.order('debt_date',{ascending:false}).order('created_at',{ascending:false});
      if(error)throw error;
      rows=data||[];
      payments={};
      if(rows.length){
        const p=await SB().from('debt_payments').select('*').in('debt_id',rows.map(r=>r.id)).order('payment_date',{ascending:true}).order('created_at',{ascending:true});
        (p.data||[]).forEach(x=>{(payments[x.debt_id]=payments[x.debt_id]||[]).push(x);});
      }
      renderHistory();
    }catch(e){console.error('[NOTA BAROKAH]',e);}
  }
  function renderHistory(){
    const el=$('nuHistory');if(!el)return;
    const list=rows.filter(r=>!search||String(r.party_name||'').toLowerCase().includes(search)||String(r.reference_no||'').toLowerCase().includes(search));
    el.innerHTML=`
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <h3 class="nb-card-title" style="margin:0"><span class="nb-ico"><i class="fa-solid fa-clock-rotate-left"></i></span>RIWAYAT NOTA</h3>
        <div class="nb-history-tools">
          <input id="nuSearch" placeholder="Cari pelanggan / no. nota..." value="${esc(search)}">
          <button type="button" class="nb-btn nb-btn-red" id="nuDelAll"><i class="fa-solid fa-trash-can"></i>&nbsp; Hapus Semua</button>
        </div>
      </div>
      <div class="nb-hint">↔ Geser tabel ke kiri/kanan untuk melihat kolom lainnya</div>
      <div id="nuDelBar"></div>
      <div class="nb-hist-wrap"><table class="nb-hist">
        <thead><tr><th>No. Nota</th><th>Tanggal</th><th>Pelanggan</th><th>Total</th><th>Total Dibayar</th><th>Sisa</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>${list.length?list.map(r=>`<tr>
          <td><b>${esc(r.reference_no||'-')}</b></td><td>${ddmmyyyy(r.debt_date)}</td>
          <td>${esc(r.party_name||'-')}${r.kind==='utang'?' <span style="color:#707782">(Utang)</span>':''}</td>
          <td>${fmt(r.total_amount)}</td><td class="nb-green">${fmt(r.paid_amount)}</td>
          <td class="nb-red">${fmt(balance(r))}</td><td>${badge(r)}</td>
          <td><button type="button" class="nb-act" data-nu-load="${esc(r.id)}" title="Muat ke form"><i class="fa-solid fa-pen"></i></button><button type="button" class="nb-act" data-nu-print="${esc(r.id)}" title="Print nota"><i class="fa-solid fa-print"></i></button><button type="button" class="nb-act" data-nu-pdf="${esc(r.id)}" title="Unduh PDF"><i class="fa-solid fa-file-pdf"></i></button>${r.phone?`<button type="button" class="nb-act" data-nu-wa="${esc(r.id)}" title="Kirim WA"><i class="fa-brands fa-whatsapp"></i></button>`:''}<button type="button" class="nb-act" data-nu-del="${esc(r.id)}" title="Hapus" style="color:#e53935"><i class="fa-solid fa-trash"></i></button></td>
        </tr>`).join(''):'<tr><td colspan="8" style="text-align:center;padding:20px;color:#999">Belum ada riwayat nota.</td></tr>'}</tbody>
      </table></div>`;
    $('nuSearch').oninput=e=>{search=e.target.value.trim().toLowerCase();const pos=e.target.selectionStart;renderHistory();const s=$('nuSearch');s.focus();s.setSelectionRange(pos,pos);};
    $('nuDelAll').onclick=delAllBar;
    el.querySelectorAll('[data-nu-load]').forEach(b=>b.onclick=()=>loadIntoForm(b.dataset.nuLoad,false));
    el.querySelectorAll('[data-nu-print]').forEach(b=>b.onclick=()=>loadIntoForm(b.dataset.nuPrint,true));
    el.querySelectorAll('[data-nu-pdf]').forEach(b=>b.onclick=()=>pdfNota(b.dataset.nuPdf));
    el.querySelectorAll('[data-nu-wa]').forEach(b=>b.onclick=()=>waNota(b.dataset.nuWa));
    el.querySelectorAll('[data-nu-del]').forEach(b=>b.onclick=()=>delBar(b.dataset.nuDel));
  }
  function loadIntoForm(id,print){
    const r=rows.find(x=>String(x.id)===String(id));if(!r)return;
    editId=r.id;renderForm(r);
    window.scrollTo({top:0,behavior:'smooth'});
    if(print)setTimeout(()=>printNotaData(r),200);
  }
  function delBar(id){
    const r=rows.find(x=>String(x.id)===String(id));if(!r)return;
    $('nuDelBar').innerHTML=`<div class="nb-warn"><b>Hapus nota ini?</b> ${esc(r.reference_no||'')} · ${esc(r.party_name||'')} · ${fmt(r.total_amount)} beserta riwayat pembayarannya.
      <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="nb-btn nb-btn-red" id="nuDelYes">Ya, Hapus</button><button type="button" class="nb-btn nb-btn-light" id="nuDelNo">Batal</button></div></div>`;
    $('nuDelNo').onclick=()=>{$('nuDelBar').innerHTML='';};
    $('nuDelYes').onclick=async()=>{
      try{
        const u=await user();const admin=await isAdmin();
        let pq=SB().from('debt_payments').delete().eq('debt_id',id);
        if(!admin)pq=pq.eq('user_id',u.id);
        await pq;
        let q=SB().from('debts_receivables').delete().eq('id',id);
        if(!admin)q=q.eq('user_id',u.id);
        const {error}=await q;if(error)throw error;
        if(editId===id){editId=null;renderForm();}
        await load();changed();
      }catch(e){alert('Gagal menghapus nota: '+(e.message||e));}
    };
  }
  function delAllBar(){
    const piu=rows.filter(r=>r.kind==='piutang').length,utg=rows.filter(r=>r.kind==='utang').length;
    $('nuDelBar').innerHTML=`<div class="nb-warn"><b>Hapus semua riwayat nota?</b><br>${piu} piutang + ${utg} utang beserta riwayat pembayarannya akan dihapus dan tidak bisa kembali.
      <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="nb-btn nb-btn-red" id="nuDelAllYes">Ya, Hapus Semua</button><button type="button" class="nb-btn nb-btn-light" id="nuDelAllNo">Batal</button></div></div>`;
    $('nuDelAllNo').onclick=()=>{$('nuDelBar').innerHTML='';};
    $('nuDelAllYes').onclick=async()=>{
      try{
        const u=await user();const admin=await isAdmin();
        let pq=SB().from('debt_payments').delete();
        pq=admin?pq.neq('id','00000000-0000-0000-0000-000000000000'):pq.eq('user_id',u.id);
        await pq;
        let q=SB().from('debts_receivables').delete();
        q=admin?q.neq('id','00000000-0000-0000-0000-000000000000'):q.eq('user_id',u.id);
        const {error}=await q;if(error)throw error;
        editId=null;renderForm();await load();changed();
      }catch(e){alert('Gagal menghapus semua nota: '+(e.message||e));}
    };
  }
  function printNotaData(r){
    const pays=(payments[r.id]||[]).map(p=>({jenis:/dp/i.test(p.note||'')?'DP':/cicilan/i.test(p.note||'')?'CICILAN':'PEMBAYARAN',note:p.note||'',amount:p.amount,date:p.payment_date}));
    const holder=document.createElement('div');
    holder.innerHTML=paperHtml({ref:r.reference_no,party:r.party_name,date:r.debt_date,items:itemsOf(r),pays,total:Number(r.total_amount||0),paid:Number(r.paid_amount||0),due:balance(r)});
    printPaper(holder.firstElementChild);
  }
  function printPaper(paper){
    if(!paper)return;
    const html='<!doctype html><html><head><meta charset="utf-8"><title>Nota Barokah Telur</title><style>@page{size:A4;margin:10mm}body{font-family:Inter,system-ui,sans-serif;color:#15181d;margin:0}.nb-paper{padding:0}.nb-paper-logo{width:120px;height:120px;border-radius:50%;background:#080a0d;color:#f6c43a;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:15px;text-align:center;margin:0 auto 10px}.nb-kop{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px dashed #30343a;padding-bottom:13px}.nb-kop-nota{font-size:28px;font-weight:900}.nb-kop-meta{font-size:11px;text-align:right}table{width:100%;border-collapse:collapse;margin-top:10px}th{background:#050505;color:#fff;font-size:10px;padding:7px;text-align:left}td{font-size:10px;padding:7px;border-bottom:1px solid #eceef1}.r{text-align:right}.nb-paper-total{display:flex;justify-content:space-between;font-size:12px;font-weight:800;padding:4px 0}.nb-badge{display:inline-block;padding:5px 9px;border-radius:6px;font-size:10px;font-weight:900}.nb-belum{background:#f7d56e;color:#6e5000}.nb-lunas{background:#bfeccf;color:#166534}.nb-divider{border-top:1px dashed #444;margin:17px 0}.nb-paper-foot{margin-top:18px;border-top:1px dashed #444;padding-top:13px;text-align:center;font-size:11px;font-style:italic;font-weight:800}.nb-paper-foot small{display:block;font-style:normal;font-weight:500;margin-top:4px}</style></head><body>'+paper.outerHTML+'</body></html>';
    const f=document.createElement('iframe');
    f.style.cssText='position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0';
    document.body.appendChild(f);
    f.onload=()=>setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print();}catch(e){}setTimeout(()=>f.remove(),1500);},250);
    f.srcdoc=html;
  }
  function loadJsPdf(){
    return new Promise((res,rej)=>{
      if(window.jspdf&&window.jspdf.jsPDF)return res(window.jspdf.jsPDF);
      const sc=document.createElement('script');
      sc.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      sc.onload=()=>res(window.jspdf.jsPDF);
      sc.onerror=()=>rej(new Error('Gagal memuat pembuat PDF. Periksa koneksi internet.'));
      document.head.appendChild(sc);
    });
  }
  async function pdfNota(id){
    const r=rows.find(x=>String(x.id)===String(id));if(!r)return;
    try{
      const JsPDF=await loadJsPdf();
      const doc=new JsPDF({unit:'mm',format:'a4'});
      doc.setFillColor(8,10,13);doc.circle(105,24,15,'F');
      doc.setTextColor(246,196,58);doc.setFont('helvetica','bold');doc.setFontSize(8);
      doc.text('BAROKAH',105,22,{align:'center'});doc.text('TELUR',105,27,{align:'center'});
      doc.setTextColor(21,24,29);doc.setFontSize(22);doc.text('NOTA',14,48);
      doc.setFontSize(10);doc.setFont('helvetica','bold');doc.text(String(r.reference_no||'-'),196,44,{align:'right'});
      doc.setFont('helvetica','normal');doc.text(longDate(r.debt_date||today()),196,50,{align:'right'});
      doc.setDrawColor(48,52,58);doc.setLineDashPattern([1.5,1.5],0);doc.line(14,53,196,53);doc.setLineDashPattern([],0);
      let y=60;
      doc.setFontSize(9);doc.text('Pelanggan',14,y);y+=5;
      doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text(String(r.party_name||'-'),14,y);y+=8;
      doc.setFillColor(5,5,5);doc.rect(14,y-4,182,7,'F');
      doc.setTextColor(255,255,255);doc.setFontSize(8);
      doc.text('No',16,y);doc.text('Barang',26,y);doc.text('Qty',90,y);doc.text('Satuan',105,y);
      doc.text('Harga',155,y,{align:'right'});doc.text('Total',194,y,{align:'right'});
      doc.setTextColor(21,24,29);y+=8;
      doc.setFont('helvetica','normal');doc.setFontSize(9);
      itemsOf(r).forEach((x,i)=>{
        doc.text(String(i+1),16,y);doc.text(String(x.name),26,y);doc.text(String(x.qty),90,y);doc.text(String(x.unit),105,y);
        doc.text(fmt(x.price),155,y,{align:'right'});doc.text(fmt(Math.round(x.qty*x.price)),194,y,{align:'right'});y+=6;
      });
      y+=2;
      [['TOTAL',r.total_amount,21,24,29],['TOTAL DIBAYAR',r.paid_amount,36,144,82],['SISA TAGIHAN',balance(r),229,57,53]].forEach(([k,v,rr,g,b])=>{
        doc.setFont('helvetica','bold');doc.setTextColor(rr,g,b);
        doc.text(k,14,y);doc.text(fmt(v),196,y,{align:'right'});y+=6;
      });
      doc.setTextColor(isLunas(r)?22:110,isLunas(r)?101:80,isLunas(r)?52:0);
      doc.text(isLunas(r)?'LUNAS':'BELUM LUNAS',196,y,{align:'right'});y+=8;
      doc.setTextColor(21,24,29);
      const pays=payments[r.id]||[];
      doc.setDrawColor(68,68,68);doc.setLineDashPattern([1.5,1.5],0);doc.line(14,y,196,y);doc.setLineDashPattern([],0);y+=7;
      doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('RINCIAN PEMBAYARAN',14,y);y+=7;
      doc.setFont('helvetica','normal');doc.setFontSize(9);
      if(pays.length)pays.forEach((p,i)=>{
        const jenis=/dp/i.test(p.note||'')?'DP':/cicilan/i.test(p.note||'')?'CICILAN':'PEMBAYARAN';
        doc.text(String(i+1),16,y);doc.text(jenis,26,y);doc.text(String(p.note||''),60,y);
        doc.text(fmt(p.amount),155,y,{align:'right'});doc.text(ddmmyyyy(p.payment_date),194,y,{align:'right'});y+=6;
      });else{doc.setTextColor(153,153,153);doc.text('Belum ada pembayaran',105,y,{align:'center'});y+=6;doc.setTextColor(21,24,29);}
      y+=6;
      doc.setDrawColor(68,68,68);doc.setLineDashPattern([1.5,1.5],0);doc.line(14,y,196,y);doc.setLineDashPattern([],0);y+=8;
      doc.setFont('helvetica','bolditalic');doc.setFontSize(10);
      doc.text('—  Terima kasih atas kepercayaan Anda  —',105,y,{align:'center'});y+=6;
      doc.setFont('helvetica','normal');doc.setFontSize(8);
      doc.text('Barang yang sudah dibeli tidak dapat dikembalikan.',105,y,{align:'center'});
      doc.save('Nota-'+(r.reference_no||'BarokahTelur')+'-'+String(r.party_name||'').replace(/[^\w]+/g,'-')+'.pdf');
    }catch(e){alert(e.message||e);}
  }
  function waNota(id){
    const r=rows.find(x=>String(x.id)===String(id));if(!r||!r.phone)return;
    let phone=String(r.phone).replace(/\D/g,'');
    if(phone.startsWith('0'))phone='62'+phone.slice(1);
    const text='Halo '+r.party_name+', ini nota dari Barokah Telur ('+(r.reference_no||'')+'). Total '+fmt(r.total_amount)+', sudah dibayar '+fmt(r.paid_amount)+', sisa '+fmt(balance(r))+' ('+(isLunas(r)?'LUNAS':'BELUM LUNAS')+'). File PDF notanya saya kirim menyusul. Terima kasih.';
    window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(text),'_blank');
  }

  function init(){
    if(!$('page-debt'))return false;
    styles();
    if(!shell())return false;
    load();
    return true;
  }
  let tries=0;
  function wait(){if(init())return;if(++tries<120)setTimeout(wait,250);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wait,{once:true});else wait();
  document.addEventListener('click',e=>{
    if(e.target.closest?.('[data-page="debt"]'))setTimeout(load,300);
  });
})();
