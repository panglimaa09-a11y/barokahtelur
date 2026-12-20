// Barokah Telur V70 - Supabase configuration
// Public browser key only. Never put service_role/secret keys here.
window.BAROKAH_SUPABASE_CONFIG = {
  url: "https://sdshagdvwhryjygvwgkn.supabase.co",
  anonKey: "sb_publishable_zbG-wnIOHVoTjVDRvs0zqQ_Aw2-K8Yc"
};

(function(){
  function load(src, attr){
    if(document.querySelector('script['+attr+']')) return;
    var s=document.createElement('script'); s.src=src; s.async=false; s.setAttribute(attr,'1'); document.head.appendChild(s);
  }
  function boot(){
    load('ui-bugfix.js?v=2','data-barokah-ui-cleanup');
    load('operasional.js?v=70.4.6','data-barokah-operasional-preview');
    load('financial-b-dashboard-preview.js?v=2','data-barokah-financial-preview-b');
    load('financial-c-dashboard-preview.js?v=70.4.2','data-barokah-financial-preview-c');
    load('utang-piutang-satuan-v70.4.3.js?v=5','data-barokah-debt-unit-preview');
    load('edit-operasional-utang-v70.4.4.js?v=1','data-barokah-edit-44');
    load('sidebar-v70.4.5.js?v=6','data-barokah-sidebar-v7045');
    load('sidebar-operasional-fix-v70.4.5.js?v=5','data-barokah-sidebar-operasional-fix');
    load('operasional-sync-v70.4.9.js?v=2','data-barokah-operational-sync-v7049');
    load('history-print-v70.4.3.js?v=1','data-barokah-history-print-v7043');
    load('stock-gudang-integrated-v70.5.3.js?v=3','data-barokah-stock-integrated-v7053');
    load('stock-gudang-integrated-hooks-v70.5.3.js?v=1','data-barokah-stock-integrated-hooks-v7053');

    // Shared business data: admin accounts can see the same records
    // even when their Auth UIDs are different.
    load('shared-data-access.js?v=2','data-barokah-shared-data-access');

    load('debt-dashboard-sync-v70.6.2.js?v=1','data-barokah-debt-dashboard-sync-v7062');
    load('debt-sync-events-v70.6.2.js?v=1','data-barokah-debt-sync-events-v7062');
    load('debt-history-sync-v70.6.3.js?v=1','data-barokah-debt-history-sync-v7063');
    load('debt-save-production-fix-v70.6.4.js?v=3','data-barokah-debt-save-production-fix-v7064');
    load('nota-utang-piutang.js?v=14','data-barokah-nota-utang-piutang');
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
})();
