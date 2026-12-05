const crypto = require('crypto');
const db = require('../config/db');
const { bookFerry } = require('./majesticService');

const generateCode = (prefix) => {
  return prefix + crypto.randomBytes(4).toString('hex').toUpperCase();
};

const fulfillPaidOrder = async (dbOrderId) => {
  const productTypeRes = await db.query(
    `SELECT p.type
     FROM ota.order_items oi
     JOIN ota.products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     LIMIT 1`,
    [dbOrderId]
  );

  const isFerry = productTypeRes.rows[0]?.type === 'ferry';

  if (isFerry) {
    const ferryItemRes = await db.query(
      `SELECT id, passengers FROM ota.order_items WHERE order_id = $1 LIMIT 1`,
      [dbOrderId]
    );
    const orderItemId = ferryItemRes.rows[0]?.id;
    const stored = ferryItemRes.rows[0]?.passengers || {};
    const ferryPassengers = stored.passengers || [];
    const snap = stored.ferrySnapshot || {};

    if (ferryPassengers.length > 0 && snap.departTripCode) {
      const mffResult = await bookFerry({
        orderId: dbOrderId,
        ...snap,
        passengers: ferryPassengers,
      });
      const mffBooking = Array.isArray(mffResult) ? mffResult[0] : mffResult;
      if (mffBooking?.BookingCode) {
        await db.query(
          `UPDATE ota.order_items SET vendor_booking_code = $1, vendor_status = $2 WHERE id = $3`,
          [mffBooking.BookingCode, mffBooking.BookingStatus || 'A', orderItemId]
        );
        console.log(`[MFF] Booking created: ${mffBooking.BookingCode} for order #${dbOrderId}`);
      } else {
        const errMessage = mffBooking?.Message || JSON.stringify(mffResult);
        await db.query(
          `UPDATE ota.order_items SET vendor_status = 'FAILED', notes = CONCAT(COALESCE(notes, ''), ' [MFF Error: ', $1::text, ']') WHERE id = $2`,
          [errMessage.slice(0, 200), orderItemId]
        );
        console.error(`[MFF] Booking failed for order #${dbOrderId}:`, errMessage);
      }
    }
  } else {
    const itemRes = await db.query(
      `SELECT id FROM ota.order_items WHERE order_id = $1 LIMIT 1`,
      [dbOrderId]
    );
    const orderItemId = itemRes.rows[0]?.id;

    if (orderItemId) {
      const referenceId = generateCode('REF-');
      const secretCode = generateCode('SC-');
      await db.query(
        `INSERT INTO ota.secret_codes (order_item_id, reference_id, secret_code, is_used)
         VALUES ($1, $2, $3, false)
         ON CONFLICT (order_item_id) DO NOTHING`,
        [orderItemId, referenceId, secretCode]
      );
    }
  }
};

module.exports = { fulfillPaidOrder };