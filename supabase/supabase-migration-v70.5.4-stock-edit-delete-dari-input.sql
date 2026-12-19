-- Barokah Telur V70.5.4 (19 Des 2026)
-- Bug edit/hapus stok: saldo historis boleh minus (penjualan tercatat sebelum
-- stok awal/pembelian masuk, dan Kasir memang mengizinkan stok minus dengan
-- peringatan). Check constraint saldo_after_butir >= 0 membuat recalc saldo
-- gagal di tengah jalan. Constraint itu dicabut; RPC edit/hapus tidak lagi
-- menolak saldo historis negatif dan menghitung ulang saldo atomik satu UPDATE.
-- Edit/hapus baris stok dari Kasir dilakukan lewat input Kasir (Riwayat);
-- baris manual lewat form input Stok Masuk. RPC di bawah melayani keduanya.

BEGIN;

ALTER TABLE public.stock_movements
  DROP CONSTRAINT IF EXISTS stock_movements_saldo_after_butir_check;

CREATE OR REPLACE FUNCTION public.recalc_own_stock_saldo()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak aktif.';
  END IF;
  v_admin := public.is_admin();
  PERFORM pg_advisory_xact_lock(hashtext('barokah_telur_warehouse_stock'));
  IF v_admin THEN
    WITH recalculated AS (
      SELECT id, COALESCE(SUM(delta_butir) OVER (
        ORDER BY created_at, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 0) AS new_saldo
      FROM public.stock_movements
    )
    UPDATE public.stock_movements sm
    SET saldo_after_butir = r.new_saldo
    FROM recalculated r WHERE sm.id = r.id;
  ELSE
    WITH recalculated AS (
      SELECT id, COALESCE(SUM(delta_butir) OVER (
        ORDER BY created_at, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 0) AS new_saldo
      FROM public.stock_movements WHERE user_id = v_uid
    )
    UPDATE public.stock_movements sm
    SET saldo_after_butir = r.new_saldo
    FROM recalculated r WHERE sm.id = r.id AND sm.user_id = v_uid;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_own_stock_movement(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_found boolean;
  v_deleted_delta numeric;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak aktif.';
  END IF;
  v_admin := public.is_admin();
  PERFORM pg_advisory_xact_lock(hashtext('barokah_telur_warehouse_stock'));
  IF v_admin THEN
    SELECT EXISTS (SELECT 1 FROM public.stock_movements WHERE id = p_id) INTO v_found;
  ELSE
    SELECT EXISTS (SELECT 1 FROM public.stock_movements WHERE id = p_id AND user_id = v_uid) INTO v_found;
  END IF;
  IF NOT v_found THEN
    RAISE EXCEPTION 'Data stok tidak ditemukan atau tidak diizinkan.';
  END IF;
  SELECT delta_butir INTO v_deleted_delta FROM public.stock_movements WHERE id = p_id;
  DELETE FROM public.stock_movements WHERE id = p_id;
  PERFORM public.recalc_own_stock_saldo();
  RETURN jsonb_build_object('ok', true, 'deleted_id', p_id, 'deleted_delta_butir', v_deleted_delta);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_own_stock_movement(
  p_id uuid, p_movement_type text, p_qty numeric, p_unit text, p_note text, p_delta_butir numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_found boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak aktif.';
  END IF;
  IF p_movement_type NOT IN ('Masuk','Keluar','Retak','Tidak Layak') THEN
    RAISE EXCEPTION 'Jenis perubahan stok tidak valid.';
  END IF;
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah stok harus lebih dari 0.';
  END IF;
  IF p_unit IS NULL OR btrim(p_unit) = '' THEN
    RAISE EXCEPTION 'Satuan wajib diisi.';
  END IF;
  IF p_delta_butir IS NULL THEN
    RAISE EXCEPTION 'Delta stok tidak valid.';
  END IF;
  v_admin := public.is_admin();
  PERFORM pg_advisory_xact_lock(hashtext('barokah_telur_warehouse_stock'));
  IF v_admin THEN
    SELECT EXISTS (SELECT 1 FROM public.stock_movements WHERE id = p_id) INTO v_found;
  ELSE
    SELECT EXISTS (SELECT 1 FROM public.stock_movements WHERE id = p_id AND user_id = v_uid) INTO v_found;
  END IF;
  IF NOT v_found THEN
    RAISE EXCEPTION 'Data stok tidak ditemukan atau tidak diizinkan.';
  END IF;
  UPDATE public.stock_movements
  SET movement_type = p_movement_type, qty = p_qty, unit = btrim(p_unit),
      note = COALESCE(p_note,''), delta_butir = p_delta_butir
  WHERE id = p_id;
  PERFORM public.recalc_own_stock_saldo();
  RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$$;

REVOKE ALL ON FUNCTION public.recalc_own_stock_saldo() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_own_stock_movement(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_own_stock_movement(uuid,text,numeric,text,text,numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recalc_own_stock_saldo() TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_own_stock_movement(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_own_stock_movement(uuid,text,numeric,text,text,numeric) TO authenticated;

-- Samakan saldo tersimpan dengan running saldo saat ini (sekali jalan).
WITH recalculated AS (
  SELECT id, COALESCE(SUM(delta_butir) OVER (
    ORDER BY created_at, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW), 0) AS new_saldo
  FROM public.stock_movements
)
UPDATE public.stock_movements sm
SET saldo_after_butir = r.new_saldo
FROM recalculated r WHERE sm.id = r.id;

COMMIT;
