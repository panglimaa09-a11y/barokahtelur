// Nota Utang Piutang — konsep Nota Barokah (18 Des 2026, minta owner via Tuan)
// Satu nota per pelanggan/supplier, banyak barang, DP/cicilan, status
// LUNAS/BELUM LUNAS otomatis, jatuh tempo, cetak nota.
// Data tetap di tabel debts_receivables + debt_payments (kolom items jsonb
// + address ditambah via SQL). Data lama tanpa items tampil sebagai 1 barang.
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
  let rows=[],payments={},tab='buat',kind='piutang',filterKind='semua',filterStatus='semua',search='';
  let detailId=null,payId=null,delId=null;

  async function user(){const sb=SB();if(!sb)throw new Error('Supabase belum siap.');const {data,error}=await sb.auth.getUser();if(error)throw error;if(!data.user)throw new Error('Sesi login tidak aktif.');return data.user;}
  async function isAdmin(){try{const r=await SB().rpc('is_admin');return !r.error&&r.data===true;}catch(e){return false;}}
  function changed(){document.dispatchEvent(new CustomEvent('barokah:debt-changed'));}
  const balance=r=>Math.max(0,Number(r.total_amount||0)-Number(r.paid_amount||0));
  const isLunas=r=>balance(r)<=0;
  function itemsOf(r){
    if(Array.isArray(r.items)&&r.items.length)return r.items;
    return [{name:r.note||'Telur',qty:Number(r.quantity||1),unit:r.unit||'Paket',price:r.quantity?Math.round(Number(r.total_amount||0)/Number(r.quantity)):Number(r.total_amount||0)}];
  }

  function styles(){
    if($('notaUtangCss'))return;
    const s=document.createElement('style');s.id='notaUtangCss';
    s.textContent=`
    .nu-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:16px 0}
    .nu-stat{background:#fff;border:1px solid #e1e7e2;border-radius:16px;padding:15px}
    .nu-stat small{display:block;color:#6d776f;font-size:11px}.nu-stat strong{display:block;font-size:20px;margin-top:6px}
    .nu-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
    .nu-tab{border:1px solid #d6ded8;background:#fff;border-radius:999px;padding:9px 16px;font-weight:800;cursor:pointer}
    .nu-tab.active{background:#14532d;color:#fff;border-color:#14532d}
    .nu-card{background:#fff;border:1px solid #e1e7e2;border-radius:18px;padding:18px;margin-top:14px}
    .nu-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
    .nu-field{display:grid;gap:6px}.nu-field.full{grid-column:1/-1}
    .nu-field label{font-size:12px;font-weight:800}
    .nu-field input,.nu-field select,.nu-field textarea{height:42px;border:1px solid #d6ded8;border-radius:10px;padding:0 11px;background:#fff;width:100%;box-sizing:border-box}
    .nu-item{display:grid;grid-template-columns:2fr .7fr .8fr 1fr 1fr auto;gap:8px;margin-bottom:8px;align-items:end}
    .nu-item input{height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 9px;width:100%;box-sizing:border-box}
    .nu-item small{font-size:10px;font-weight:800;color:#6d776f;display:block;margin-bottom:4px}
    .nu-badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:900}
    .nu-lunas{background:#e6f4ea;color:#0d5b45}.nu-belum{background:#fff0ee;color:#b42318}
    .nu-nota{border:1px solid #e1e7e2;border-radius:16px;padding:15px;margin-top:12px;background:#fff}
    .nu-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:11px}
    .nu-actions button{border-radius:9px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer;border:1px solid #d6ded8;background:#fff}
    .nu-total{display:flex;justify-content:space-between;padding:7px 0;border-top:1px dashed #e1e7e2;font-size:14px}
    .nu-warn{margin-top:12px;padding:13px;border:1px solid #f2cdc9;background:#fff0ee;border-radius:12px;color:#7a271a}
    .nu-pay{margin-top:12px;padding:13px;border:1px solid #bcd8c3;background:#eef6ef;border-radius:12px}
    @media(max-width:760px){.nu-summary{grid-template-columns:1fr}.nu-grid{grid-template-columns:1fr}.nu-item{grid-template-columns:1fr 1fr}}
    `;
    document.head.appendChild(s);
  }

  function shell(){
    const page=$('page-debt');if(!page)return false;
    page.innerHTML=`
    <div class="hero"><div class="eyebrow">NOTA UTANG PIUTANG</div><h1>Utang Piutang</h1>
    <p>Konsep nota per pelanggan/supplier: banyak barang dalam satu nota, DP/cicilan, status lunas otomatis, bisa dicetak.</p></div>
    <div class="nu-summary">
      <div class="nu-stat"><small>Total Piutang Belum Lunas</small><strong id="nuSumPiutang">Rp 0</strong></div>
      <div class="nu-stat"><small>Total Utang Belum Lunas</small><strong id="nuSumUtang">Rp 0</strong></div>
      <div class="nu-stat"><small>Nota Lunas</small><strong id="nuSumLunas">0</strong></div>
    </div>
    <div class="nu-tabs">
      <button type="button" class="nu-tab" data-nu-tab="buat">🧾 Buat Nota</button>
      <button type="button" class="nu-tab" data-nu-tab="daftar">📋 Daftar Nota</button>
      <button type="button" class="nu-tab" data-nu-tab="pelanggan">👥 Pelanggan</button>
    </div>
    <div id="nuBuat"></div><div id="nuDaftar" style="display:none"></div><div id="nuPelanggan" style="display:none"></div>`;
    page.querySelectorAll('[data-nu-tab]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.nuTab)));
    renderForm();setTab('buat');
    return true;
  }
  function setTab(t){
    tab=t;
    document.querySelectorAll('[data-nu-tab]').forEach(b=>b.classList.toggle('active',b.dataset.nuTab===t));
    $('nuBuat').style.display=t==='buat'?'block':'none';
    $('nuDaftar').style.display=t==='daftar'?'block':'none';
    $('nuPelanggan').style.display=t==='pelanggan'?'block':'none';
    if(t==='daftar')renderList();
    if(t==='pelanggan')renderCustomers();
  }

  function itemRow(it){
    it=it||{name:'Telur Ayam Ras',qty:1,unit:'Ikat',price:''};
    return `<div class="nu-item">
      <div><small>Nama Barang</small><input class="nu-it-name" value="${esc(it.name)}" placeholder="Nama barang"></div>
      <div><small>Jumlah</small><input class="nu-it-qty" type="text" inputmode="decimal" value="${esc(it.qty)}"></div>
      <div><small>Satuan</small><input class="nu-it-unit" value="${esc(it.unit)}" placeholder="Ikat/Papan/Butir"></div>
      <div><small>Harga Satuan</small><input class="nu-it-price" type="text" inputmode="numeric" value="${it.price?Number(it.price).toLocaleString('id-ID'):''}" placeholder="0"></div>
      <div><small>Subtotal</small><input class="nu-it-sub" readonly value="Rp 0"></div>
      <button type="button" class="btn danger nu-it-del" title="Hapus barang">✕</button>
    </div>`;
  }
  function readItems(){
    return [...document.querySelectorAll('.nu-item')].map(el=>({
      name:el.querySelector('.nu-it-name').value.trim(),
      qty:Number(String(el.querySelector('.nu-it-qty').value).replace(',','.'))||0,
      unit:el.querySelector('.nu-it-unit').value.trim()||'Butir',
      price:money(el.querySelector('.nu-it-price').value)
    })).filter(x=>x.name&&x.qty>0);
  }
  function recalc(){
    let total=0;
    document.querySelectorAll('.nu-item').forEach(el=>{
      const q=Number(String(el.querySelector('.nu-it-qty').value).replace(',','.'))||0;
      const p=money(el.querySelector('.nu-it-price').value);
      const sub=Math.round(q*p);total+=sub;
      el.querySelector('.nu-it-sub').value=fmt(sub);
    });
    const dp=money($('nuDp')?.value);
    $('nuTotal').textContent=fmt(total);
    $('nuSisa').textContent=fmt(Math.max(0,total-dp));
    const st=$('nuStatus');
    if(st){const lunas=total>0&&dp>=total;st.textContent=lunas?'LUNAS':'BELUM LUNAS';st.className='nu-badge '+(lunas?'nu-lunas':'nu-belum');}
    return total;
  }
  function renderForm(){
    const names=[...new Set(rows.map(r=>r.party_name).filter(Boolean))];
    $('nuBuat').innerHTML=`
    <form id="nuForm" class="nu-card">
      <div class="nu-grid">
        <div class="nu-field"><label>Jenis Nota</label>
          <select id="nuKind"><option value="piutang" ${kind==='piutang'?'selected':''}>Piutang (pelanggan berutang ke kita)</option><option value="utang" ${kind==='utang'?'selected':''}>Utang (kita berutang ke supplier)</option></select></div>
        <div class="nu-field"><label>No. Nota</label><input id="nuRef" readonly placeholder="Dibuat otomatis"></div>
        <div class="nu-field"><label>Nama Pelanggan / Supplier</label><input id="nuParty" list="nuPartyList" required placeholder="Nama"><datalist id="nuPartyList">${names.map(n=>`<option value="${esc(n)}">`).join('')}</datalist></div>
        <div class="nu-field"><label>Telepon / WhatsApp</label><input id="nuPhone" placeholder="08xxxxxxxxxx"></div>
        <div class="nu-field full"><label>Alamat</label><input id="nuAddress" placeholder="Alamat pelanggan/supplier"></div>
        <div class="nu-field"><label>Tanggal Nota</label><input id="nuDate" type="date" value="${today()}"></div>
        <div class="nu-field"><label>Jatuh Tempo</label><input id="nuDue" type="date"></div>
      </div>
      <h3 style="margin:18px 0 10px">Barang</h3>
      <div id="nuItems">${itemRow()}</div>
      <button type="button" class="btn ghost" id="nuAddItem">+ Tambah Barang</button>
      <div style="margin-top:16px">
        <div class="nu-total"><span>Total Nota</span><b id="nuTotal">Rp 0</b></div>
        <div class="nu-total"><span>Dibayar (DP)</span><input id="nuDp" type="text" inputmode="numeric" placeholder="0" style="height:38px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px;text-align:right"></div>
        <div class="nu-total"><span>Sisa</span><b id="nuSisa">Rp 0</b></div>
        <div class="nu-total"><span>Status</span><span id="nuStatus" class="nu-badge nu-belum">BELUM LUNAS</span></div>
      </div>
      <div class="nu-field" style="margin-top:12px"><label>Catatan</label><input id="nuNote" placeholder="Catatan tambahan (opsional)"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
        <button type="submit" class="btn primary">Simpan Nota</button>
        <button type="button" class="btn ghost" id="nuReset">Reset</button>
      </div>
    </form>`;
    $('nuKind').addEventListener('change',e=>{kind=e.target.value;});
    $('nuAddItem').addEventListener('click',()=>{$('nuItems').insertAdjacentHTML('beforeend',itemRow({name:'',qty:1,unit:'Butir',price:''}));bindItems();});
    $('nuReset').addEventListener('click',()=>{renderForm();fillRef();});
    $('nuDp').addEventListener('input',e=>{e.target.value=ribuan(e.target.value);recalc();});
    $('nuForm').addEventListener('submit',save);
    bindItems();recalc();fillRef();
  }
  function bindItems(){
    document.querySelectorAll('.nu-item').forEach(el=>{
      el.querySelectorAll('input').forEach(inp=>inp.oninput=()=>{
        if(inp.classList.contains('nu-it-price'))inp.value=ribuan(inp.value);
        recalc();
      });
      el.querySelector('.nu-it-del').onclick=()=>{
        if(document.querySelectorAll('.nu-item').length<=1){alert('Nota minimal punya 1 barang.');return;}
        el.remove();recalc();
      };
    });
  }
  async function fillRef(){
    try{const r=await SB().rpc('next_invoice_number');if(!r.error&&r.data&&$('nuRef'))$('nuRef').value=r.data;}catch(e){}
  }
  async function ownerId(u){
    if(!(await isAdmin()))return u.id;
    const latest=rows.find(r=>r.user_id);
    return latest?latest.user_id:u.id;
  }
  async function save(ev){
    ev.preventDefault();
    try{
      const u=await user();
      const party=$('nuParty').value.trim();
      const items=readItems();
      const total=items.reduce((s,x)=>s+Math.round(x.qty*x.price),0);
      const dp=Math.min(money($('nuDp').value),total);
      if(!party||!items.length||total<=0){alert('Isi nama dan minimal 1 barang dengan harga.');return;}
      const payload={
        user_id:await ownerId(u),kind,party_type:kind==='piutang'?'pelanggan':'supplier',
        party_name:party,phone:$('nuPhone').value.trim(),address:$('nuAddress').value.trim(),
        reference_no:$('nuRef').value||'',debt_date:$('nuDate').value||today(),
        due_date:$('nuDue').value||null,total_amount:total,paid_amount:dp,
        quantity:items.reduce((s,x)=>s+x.qty,0),unit:items[0].unit,
        items,note:$('nuNote').value.trim()
      };
      const {data,error}=await SB().from('debts_receivables').insert(payload).select('*').single();
      if(error)throw error;
      if(dp>0){
        await SB().from('debt_payments').insert({debt_id:data.id,user_id:u.id,payment_date:today(),amount:dp,note:dp>=total?'Lunas':'DP'});
      }
      await load();changed();renderForm();
      alert('Nota berhasil disimpan. Status: '+(dp>=total?'LUNAS':'BELUM LUNAS')+'.');
      setTab('daftar');
    }catch(e){alert('Gagal menyimpan nota: '+(e.message||e));}
  }

  async function load(){
    try{
      const u=await user();let q=SB().from('debts_receivables').select('*');
      if(!(await isAdmin()))q=q.eq('user_id',u.id);
      const {data,error}=await q.order('debt_date',{ascending:false}).order('created_at',{ascending:false});
      if(error)throw error;
      rows=data||[];
      const ids=rows.map(r=>r.id);
      payments={};
      if(ids.length){
        const p=await SB().from('debt_payments').select('*').in('debt_id',ids).order('payment_date',{ascending:true}).order('created_at',{ascending:true});
        (p.data||[]).forEach(x=>{(payments[x.debt_id]=payments[x.debt_id]||[]).push(x);});
      }
      renderSummary();
      if(tab==='daftar')renderList();
      if(tab==='pelanggan')renderCustomers();
    }catch(e){console.error('[NOTA UTANG]',e);}
  }
  function renderSummary(){
    const piu=rows.filter(r=>r.kind==='piutang').reduce((s,r)=>s+balance(r),0);
    const utg=rows.filter(r=>r.kind==='utang').reduce((s,r)=>s+balance(r),0);
    if($('nuSumPiutang'))$('nuSumPiutang').textContent=fmt(piu);
    if($('nuSumUtang'))$('nuSumUtang').textContent=fmt(utg);
    if($('nuSumLunas'))$('nuSumLunas').textContent=rows.filter(isLunas).length+' nota';
  }
  function renderList(){
    const list=rows.filter(r=>
      (filterKind==='semua'||r.kind===filterKind)&&
      (filterStatus==='semua'||(filterStatus==='lunas'?isLunas(r):!isLunas(r)))&&
      (!search||String(r.party_name||'').toLowerCase().includes(search)||String(r.reference_no||'').toLowerCase().includes(search))
    );
    $('nuDaftar').innerHTML=`
    <div class="nu-card">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <select id="nuFilterKind" style="height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px">
          <option value="semua" ${filterKind==='semua'?'selected':''}>Semua Jenis</option>
          <option value="piutang" ${filterKind==='piutang'?'selected':''}>Piutang</option>
          <option value="utang" ${filterKind==='utang'?'selected':''}>Utang</option>
        </select>
        <select id="nuFilterStatus" style="height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px">
          <option value="semua" ${filterStatus==='semua'?'selected':''}>Semua Status</option>
          <option value="belum" ${filterStatus==='belum'?'selected':''}>Belum Lunas</option>
          <option value="lunas" ${filterStatus==='lunas'?'selected':''}>Lunas</option>
        </select>
        <input id="nuSearch" placeholder="Cari nama / no nota" value="${esc(search)}" style="height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px;flex:1;min-width:160px">
        <button type="button" class="btn danger" id="nuResetList">Reset Daftar</button>
      </div>
      <div id="nuResetBar"></div>
      ${list.length?list.map(notaCard).join(''):'<p style="color:#6d776f;margin-top:16px">Belum ada nota.</p>'}
    </div>`;
    $('nuFilterKind').onchange=e=>{filterKind=e.target.value;renderList();};
    $('nuFilterStatus').onchange=e=>{filterStatus=e.target.value;renderList();};
    $('nuSearch').oninput=e=>{search=e.target.value.trim().toLowerCase();const pos=e.target.selectionStart;renderList();const s=$('nuSearch');s.focus();s.setSelectionRange(pos,pos);};
    $('nuResetList').onclick=resetList;
    bindCards();
  }
  function notaCard(r){
    const lunas=isLunas(r),sisa=balance(r);
    const pays=payments[r.id]||[];
    return `<div class="nu-nota">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div><b>${esc(r.party_name||'-')}</b> <span class="nu-badge ${lunas?'nu-lunas':'nu-belum'}">${lunas?'LUNAS':'BELUM LUNAS'}</span>
        <div style="font-size:12px;color:#6d776f;margin-top:4px">${esc(r.reference_no||'')} · ${r.kind==='piutang'?'Piutang':'Utang'} · ${esc(r.debt_date||'')}${r.due_date?' · Jatuh tempo '+esc(r.due_date):''}${r.phone?' · '+esc(r.phone):''}</div></div>
        <div style="text-align:right"><b>${fmt(r.total_amount)}</b><div style="font-size:12px;color:#6d776f">Dibayar ${fmt(r.paid_amount)} · Sisa <b>${fmt(sisa)}</b></div></div>
      </div>
      ${detailId===r.id?`<div style="margin-top:12px">
        ${itemsOf(r).map(x=>`<div class="nu-total"><span>${esc(x.name)} — ${esc(x.qty)} ${esc(x.unit)} × ${fmt(x.price)}</span><b>${fmt(Math.round(x.qty*x.price))}</b></div>`).join('')}
        ${r.address?`<div style="font-size:12px;color:#6d776f;margin-top:8px">Alamat: ${esc(r.address)}</div>`:''}
        ${r.note&&Array.isArray(r.items)?`<div style="font-size:12px;color:#6d776f">Catatan: ${esc(r.note)}</div>`:''}
        <div style="margin-top:10px"><b style="font-size:13px">Riwayat Pembayaran</b>
        ${pays.length?pays.map(p=>`<div class="nu-total"><span>${esc(p.payment_date||'')} · ${esc(p.note||'Pembayaran')}</span><b>${fmt(p.amount)}</b></div>`).join(''):'<div style="font-size:12px;color:#6d776f">Belum ada pembayaran.</div>'}
        </div></div>`:''}
      ${payId===r.id?`<div class="nu-pay"><b>Tambah Pembayaran — ${esc(r.party_name||'')}</b>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <input id="nuPayAmount" type="text" inputmode="numeric" placeholder="Nominal" style="height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px">
          <input id="nuPayNote" placeholder="Keterangan (mis. Cicilan 1)" style="height:40px;border:1px solid #d6ded8;border-radius:9px;padding:0 10px;flex:1;min-width:150px">
          <button type="button" class="btn primary" data-nu-pay-save="${esc(r.id)}">Simpan Bayar</button>
          <button type="button" class="btn ghost" data-nu-pay-cancel="1">Batal</button>
        </div><div style="font-size:12px;margin-top:7px">Sisa saat ini ${fmt(sisa)}</div></div>`:''}
      ${delId===r.id?`<div class="nu-warn"><b>Hapus nota ini?</b><br>${esc(r.party_name||'')} · ${fmt(r.total_amount)} beserta riwayat pembayarannya.
        <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn danger" data-nu-del-yes="${esc(r.id)}">Ya, Hapus</button><button type="button" class="btn ghost" data-nu-del-no="1">Batal</button></div></div>`:''}
      <div class="nu-actions">
        <button type="button" data-nu-detail="${esc(r.id)}">${detailId===r.id?'Tutup Detail':'Detail'}</button>
        ${lunas?'':`<button type="button" data-nu-pay="${esc(r.id)}">💳 Bayar / Cicilan</button>`}
        <button type="button" data-nu-print="${esc(r.id)}">🖨 Cetak Nota</button>
        <button type="button" data-nu-del="${esc(r.id)}" style="color:#b42318">Hapus</button>
      </div>
    </div>`;
  }
  function bindCards(){
    const root=$('nuDaftar');if(!root)return;
    root.querySelectorAll('[data-nu-detail]').forEach(b=>b.onclick=()=>{detailId=detailId===b.dataset.nuDetail?null:b.dataset.nuDetail;renderList();});
    root.querySelectorAll('[data-nu-pay]').forEach(b=>b.onclick=()=>{
      payId=b.dataset.nuPay;delId=null;renderList();
      const pays=payments[payId]||[];
      const noteEl=$('nuPayNote');
      if(noteEl)noteEl.value=pays.length?'Cicilan '+(pays.length):'Cicilan 1';
      const amt=$('nuPayAmount');if(amt){amt.oninput=()=>{amt.value=ribuan(amt.value);};amt.focus();}
    });
    root.querySelectorAll('[data-nu-pay-cancel]').forEach(b=>b.onclick=()=>{payId=null;renderList();});
    root.querySelectorAll('[data-nu-pay-save]').forEach(b=>b.onclick=()=>paySave(b.dataset.nuPaySave));
    root.querySelectorAll('[data-nu-del]').forEach(b=>b.onclick=()=>{delId=b.dataset.nuDel;payId=null;renderList();});
    root.querySelectorAll('[data-nu-del-no]').forEach(b=>b.onclick=()=>{delId=null;renderList();});
    root.querySelectorAll('[data-nu-del-yes]').forEach(b=>b.onclick=()=>delNota(b.dataset.nuDelYes));
    root.querySelectorAll('[data-nu-print]').forEach(b=>b.onclick=()=>printNota(b.dataset.nuPrint));
  }
  async function paySave(id){
    try{
      const r=rows.find(x=>String(x.id)===String(id));if(!r)return;
      const amount=money($('nuPayAmount').value);
      const note=$('nuPayNote').value.trim()||'Pembayaran';
      if(amount<=0){alert('Isi nominal pembayaran.');return;}
      const u=await user();
      const {data:p,error:pe}=await SB().from('debt_payments').insert({debt_id:id,user_id:u.id,payment_date:today(),amount,note}).select('*').single();
      if(pe)throw pe;
      const paid=Math.min(Number(r.total_amount||0),Number(r.paid_amount||0)+amount);
      let q=SB().from('debts_receivables').update({paid_amount:paid}).eq('id',id);
      if(!(await isAdmin()))q=q.eq('user_id',u.id);
      const {error:ue}=await q;
      if(ue){await SB().from('debt_payments').delete().eq('id',p.id);throw ue;}
      payId=null;await load();changed();
      alert(paid>=Number(r.total_amount||0)?'Pembayaran tercatat. Nota sudah LUNAS.':'Pembayaran berhasil dicatat.');
    }catch(e){alert('Gagal mencatat pembayaran: '+(e.message||e));}
  }
  async function delNota(id){
    try{
      const u=await user();const admin=await isAdmin();
      let pq=SB().from('debt_payments').delete().eq('debt_id',id);
      if(!admin)pq=pq.eq('user_id',u.id);
      await pq;
      let q=SB().from('debts_receivables').delete().eq('id',id);
      if(!admin)q=q.eq('user_id',u.id);
      const {error}=await q;if(error)throw error;
      delId=null;await load();changed();
    }catch(e){alert('Gagal menghapus nota: '+(e.message||e));}
  }
  function resetList(){
    const bar=$('nuResetBar');if(!bar)return;
    const piu=rows.filter(r=>r.kind==='piutang').length,utg=rows.filter(r=>r.kind==='utang').length;
    bar.innerHTML=`<div class="nu-warn"><b>Hapus SEMUA nota?</b><br>${piu} piutang + ${utg} utang beserta riwayat pembayarannya akan dihapus dan tidak bisa kembali.
      <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn danger" id="nuResetYes">Ya, Hapus Semua</button><button type="button" class="btn ghost" id="nuResetNo">Batal</button></div></div>`;
    $('nuResetNo').onclick=()=>{bar.innerHTML='';};
    $('nuResetYes').onclick=async()=>{
      try{
        const u=await user();const admin=await isAdmin();
        let pq=SB().from('debt_payments').delete();
        pq=admin?pq.neq('id','00000000-0000-0000-0000-000000000000'):pq.eq('user_id',u.id);
        await pq;
        let q=SB().from('debts_receivables').delete();
        q=admin?q.neq('id','00000000-0000-0000-0000-000000000000'):q.eq('user_id',u.id);
        const {error}=await q;if(error)throw error;
        await load();changed();
      }catch(e){alert('Gagal reset daftar: '+(e.message||e));}
    };
  }
  function renderCustomers(){
    const map={};
    rows.forEach(r=>{
      const k=(r.party_name||'-').trim();
      map[k]=map[k]||{name:k,phone:r.phone||'',address:r.address||'',nota:0,sisa:0,total:0};
      map[k].nota++;map[k].sisa+=balance(r);map[k].total+=Number(r.total_amount||0);
      if(r.phone)map[k].phone=r.phone;
      if(r.address)map[k].address=r.address;
    });
    const list=Object.values(map).sort((a,b)=>b.sisa-a.sisa);
    $('nuPelanggan').innerHTML=`<div class="nu-card">${list.length?list.map(c=>`
      <div class="nu-nota"><b>${esc(c.name)}</b>
      <div style="font-size:12px;color:#6d776f;margin-top:4px">${esc(c.phone)}${c.address?' · '+esc(c.address):''}</div>
      <div style="font-size:13px;margin-top:7px">${c.nota} nota · Total ${fmt(c.total)} · Sisa <b>${fmt(c.sisa)}</b></div></div>`).join('')
      :'<p style="color:#6d776f">Belum ada pelanggan.</p>'}</div>`;
  }
  function printNota(id){
    const r=rows.find(x=>String(x.id)===String(id));if(!r)return;
    const pays=payments[r.id]||[];
    const html='<!doctype html><html><head><meta charset="utf-8"><title>Nota '+esc(r.reference_no||'')+'</title><style>@page{size:A5 portrait;margin:10mm}body{font-family:Arial,sans-serif;color:#172018;margin:0}.head{text-align:center;border-bottom:2px solid #14532d;padding-bottom:10px}.brand{font-size:20px;font-weight:900;color:#14532d}.sub{font-size:11px;color:#666}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{padding:6px;border-bottom:1px solid #e5e5e5;text-align:left}td.r,th.r{text-align:right}.tot{display:flex;justify-content:space-between;padding:6px 0;font-size:13px}.stamp{display:inline-block;border:2px solid '+(isLunas(r)?'#0d5b45':'#b42318')+';color:'+(isLunas(r)?'#0d5b45':'#b42318')+';font-weight:900;padding:4px 14px;border-radius:8px;transform:rotate(-3deg);margin-top:12px}.foot{margin-top:18px;font-size:11px;color:#666;text-align:center}</style></head><body>'
      +'<div class="head"><div class="brand">BAROKAH TELUR</div><div class="sub">Nota '+(r.kind==='piutang'?'Piutang':'Utang')+' · '+esc(r.reference_no||'')+' · '+esc(r.debt_date||'')+(r.due_date?' · Jatuh tempo '+esc(r.due_date):'')+'</div></div>'
      +'<p style="font-size:13px"><b>'+esc(r.party_name||'-')+'</b>'+(r.phone?'<br>'+esc(r.phone):'')+(r.address?'<br>'+esc(r.address):'')+'</p>'
      +'<table><thead><tr><th>Barang</th><th class="r">Jumlah</th><th class="r">Harga</th><th class="r">Subtotal</th></tr></thead><tbody>'
      +itemsOf(r).map(x=>'<tr><td>'+esc(x.name)+'</td><td class="r">'+esc(x.qty)+' '+esc(x.unit)+'</td><td class="r">'+fmt(x.price)+'</td><td class="r">'+fmt(Math.round(x.qty*x.price))+'</td></tr>').join('')
      +'</tbody></table>'
      +'<div class="tot"><span>Total</span><b>'+fmt(r.total_amount)+'</b></div>'
      +'<div class="tot"><span>Dibayar</span><b>'+fmt(r.paid_amount)+'</b></div>'
      +'<div class="tot"><span>Sisa</span><b>'+fmt(balance(r))+'</b></div>'
      +(pays.length?'<p style="font-size:12px"><b>Riwayat Pembayaran</b><br>'+pays.map(p=>esc(p.payment_date||'')+' · '+esc(p.note||'Pembayaran')+' · '+fmt(p.amount)).join('<br>')+'</p>':'')
      +'<div class="stamp">'+(isLunas(r)?'LUNAS':'BELUM LUNAS')+'</div>'
      +'<div class="foot">Terima kasih.</div></body></html>';
    const f=document.createElement('iframe');
    f.style.cssText='position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0';
    document.body.appendChild(f);
    f.onload=()=>setTimeout(()=>{try{f.contentWindow.focus();f.contentWindow.print();}catch(e){}setTimeout(()=>f.remove(),1500);},250);
    f.srcdoc=html;
  }

  function init(){
    if(!$('page-debt'))return false;
    styles();
    if(!shell())return false;
    load();
    document.addEventListener('barokah:debt-changed',()=>{});
    return true;
  }
  let tries=0;
  function wait(){if(init())return;if(++tries<120)setTimeout(wait,250);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wait,{once:true});else wait();
  // Muat ulang saat halaman Utang Piutang dibuka
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('[data-page="debt"]');
    if(b)setTimeout(load,300);
  });
})();
