(function(){
  'use strict';
  function syncOperational(){
    try{
      window.dispatchEvent(new CustomEvent('barokah:operational-open'));
      if(window.BarokahOperationalSync && typeof window.BarokahOperationalSync.sync==='function'){
        window.BarokahOperationalSync.sync();
      }
    }catch(e){console.warn('Operational sync trigger failed:',e);}
  }
  function init(){
    var side=document.getElementById('barokahSidebar');
    if(!side)return false;
    var menu=side.querySelector('.bs-menu');
    if(!menu)return false;

    var old=side.querySelector('[data-page="operasional"]');
    if(old)old.remove();

    // Menu Operasional beranak (18 Des 2026): Uang Masuk/Keluar Operasional,
    // dibedakan dari Kasir. Anak membuka halaman operasional dengan Jenis
    // form + filter riwayat sesuai pilihan.
    var opChildren=side.querySelectorAll('[data-op-kind]');
    if(opChildren.length){
      function openOperational(kind){
        function openPage(){
          if(typeof window.showPage==='function')window.showPage('operational');
          var p=document.getElementById('page-operational');
          if(p){document.querySelectorAll('.page').forEach(function(x){x.classList.remove('active')});p.classList.add('active');}
          side.querySelectorAll('.bs-btn[data-page]').forEach(function(x){x.classList.remove('active')});
          opChildren.forEach(function(x){x.classList.toggle('active',x.dataset.opKind===kind)});
          var opBtn=document.getElementById('bsOpBtn');if(opBtn)opBtn.classList.add('child-active');
          setTimeout(function(){
            var k=document.getElementById('opKind');if(k){k.value=kind;k.dispatchEvent(new Event('change',{bubbles:true}));}
            var flt=document.getElementById('opFilter');if(flt){flt.value=kind;flt.dispatchEvent(new Event('change',{bubbles:true}));}
            syncOperational();
          },80);
          if(window.innerWidth<=900)side.classList.remove('open');
        }
        if(document.getElementById('page-operational')){openPage();return;}
        var s=document.createElement('script');
        s.src='operasional.js?v=70.4.10-route-fix';s.async=false;
        s.onload=function(){setTimeout(openPage,150)};
        s.onerror=function(){alert('Modul Operasional gagal dimuat. Periksa file operasional.js.');};
        document.head.appendChild(s);
      }
      opChildren.forEach(function(b){b.addEventListener('click',function(){openOperational(b.dataset.opKind)})});
      return true;
    }

    var existing=side.querySelector('[data-page="operational"]');
    if(existing){
      existing.onclick=function(){
        if(typeof window.showPage==='function')window.showPage('operational');
        var p=document.getElementById('page-operational');
        if(p){document.querySelectorAll('.page').forEach(function(x){x.classList.remove('active')});p.classList.add('active');}
        side.querySelectorAll('.bs-btn[data-page]').forEach(function(x){x.classList.toggle('active',x.dataset.page==='operational')});
        setTimeout(syncOperational,50);
      };
      return true;
    }

    var b=document.createElement('button');
    b.className='bs-btn';
    b.dataset.page='operational';
    b.innerHTML='<span class="bs-icon">🏢</span><span class="bs-label">Operasional</span>';
    // 18 Des 2026: JANGAN beri style highlight permanen — tombol terlihat
    // selalu aktif di semua halaman. Highlight cukup dari class .active
    // (di-toggle handler klik di bawah + wrapper showPage sidebar utama).
    b.addEventListener('click',function(){
      function openPage(){
        if(typeof window.showPage==='function')window.showPage('operational');
        var p=document.getElementById('page-operational');
        if(p){document.querySelectorAll('.page').forEach(function(x){x.classList.remove('active')});p.classList.add('active');}
        side.querySelectorAll('.bs-btn[data-page]').forEach(function(x){x.classList.toggle('active',x.dataset.page==='operational')});
        setTimeout(syncOperational,50);
      }
      if(document.getElementById('page-operational')){openPage();return;}
      var s=document.createElement('script');
      s.src='operasional.js?v=70.4.10-route-fix';
      s.async=false;
      s.onload=function(){setTimeout(openPage,150)};
      s.onerror=function(){alert('Modul Operasional gagal dimuat. Periksa file operasional.js.');};
      document.head.appendChild(s);
    });
    menu.appendChild(b);
    return true;
  }
  var tries=0;
  function wait(){if(init())return;if(++tries<100)setTimeout(wait,100)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wait,{once:true});else wait();
})();