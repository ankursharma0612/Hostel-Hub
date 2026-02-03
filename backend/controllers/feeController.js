import pool from '../config/database.js';

// Get fee structure
export const getFeeStructure = async (req, res, next) => {
  try {
    const [fees] = await pool.execute(
      `SELECT * FROM fee_structure 
       WHERE is_active = TRUE 
       ORDER BY fee_type`
    );
    res.json(fees);
  } catch (error) {
    next(error);
  }
};

// Get pending dues for student
export const getPendingDues = async (req, res, next) => {
  try {
    const { student_id } = req.params;

    const [dues] = await pool.execute(
      `SELECT 
        fs.fee_id,
        fs.fee_type,
        fs.amount as fee_amount,
        COALESCE(SUM(CASE WHEN fp.payment_status = 'Completed' THEN fp.amount_paid ELSE 0 END), 0) as total_paid,
        (fs.amount - COALESCE(SUM(CASE WHEN fp.payment_status = 'Completed' THEN fp.amount_paid ELSE 0 END), 0)) as pending_amount
      FROM fee_structure fs
      LEFT JOIN fee_payments fp ON fs.fee_id = fp.fee_id AND fp.student_id = ?
      WHERE fs.is_active = TRUE
      GROUP BY fs.fee_id, fs.fee_type, fs.amount
      HAVING pending_amount > 0`,
      [student_id]
    );

    res.json(dues);
  } catch (error) {
    next(error);
  }
};

// Get payment history
export const getPaymentHistory = async (req, res, next) => {
  try {
    const { student_id } = req.params;

    const [payments] = await pool.execute(
      `SELECT fp.*, fs.fee_type, pm.mode_name as payment_mode
       FROM fee_payments fp
       JOIN fee_structure fs ON fp.fee_id = fs.fee_id
       JOIN payment_modes pm ON fp.payment_mode_id = pm.mode_id
       WHERE fp.student_id = ?
       ORDER BY fp.payment_date DESC`,
      [student_id]
    );

    res.json(payments);
  } catch (error) {
    next(error);
  }
};

// Make payment
export const makePayment = async (req, res, next) => {
  try {
    const { student_id, fee_id, amount_paid, payment_date, payment_mode_id, transaction_id, remarks } = req.body;
    const created_by = req.user.user_id;

    const [result] = await pool.execute(
      `INSERT INTO fee_payments 
       (student_id, fee_id, amount_paid, payment_date, payment_mode_id, transaction_id, remarks, created_by, payment_status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed')`,
      [
        student_id,
        fee_id,
        amount_paid,
        payment_date || new Date().toISOString().split('T')[0],
        payment_mode_id,
        transaction_id,
        remarks,
        created_by,
      ]
    );

    // Get created payment with details
    const [payments] = await pool.execute(
      `SELECT fp.*, fs.fee_type, pm.mode_name as payment_mode
       FROM fee_payments fp
       JOIN fee_structure fs ON fp.fee_id = fs.fee_id
       JOIN payment_modes pm ON fp.payment_mode_id = pm.mode_id
       WHERE fp.payment_id = ?`,
      [result.insertId]
    );

    res.status(201).json(payments[0]);
  } catch (error) {
    next(error);
  }
};

