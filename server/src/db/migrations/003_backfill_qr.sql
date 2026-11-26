-- Pastikan semua penugasan yang sudah ada memiliki token check-in.
UPDATE examination_assignments
SET qr_token = lower(hex(randomblob(18)))
WHERE qr_token IS NULL OR qr_token = '';
