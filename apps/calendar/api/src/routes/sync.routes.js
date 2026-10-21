const express = require('express');
const router = express.Router();
const pool = require('../db/pool');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

// Sync national holidays from public API (admin only)
router.post('/sync-holidays', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { year } = req.body;
    const targetYear = year || new Date().getFullYear();
    
    // Fetch from public Indonesian holidays API
    const fetch = (await import('node-fetch')).default;
    const response = await fetch(`https://api-harilibur.vercel.app/api?year=${targetYear}`, {
      timeout: 10000
    });
    
    if (!response.ok) {
      return res.status(502).json({ 
        error: { code: 'API_ERROR', message: `Failed to fetch holidays: ${response.status}` } 
      });
    }
    
    const holidays = await response.json();
    
    if (!Array.isArray(holidays)) {
      return res.status(502).json({ 
        error: { code: 'INVALID_FORMAT', message: 'Invalid holidays format' } 
      });
    }
    
    // Map and insert/update holidays
    let inserted = 0;
    let updated = 0;
    
    for (const holiday of holidays) {
      const dateStr = holiday.holiday_date; // format: YYYY-MM-DD
      const name = holiday.holiday_name;
      const description = holiday.description || name;
      
      // Check if exists
      const existing = await pool.query(
        'SELECT id FROM holidays WHERE date = $1',
        [dateStr]
      );
      
      if (existing.rows.length > 0) {
        // Update
        await pool.query(
          `UPDATE holidays SET name = $1, description = $2, synced_at = NOW()
           WHERE date = $3`,
          [name, description, dateStr]
        );
        updated++;
      } else {
        // Insert
        await pool.query(
          `INSERT INTO holidays (date, name, description, synced_at)
           VALUES ($1, $2, $3, NOW())`,
          [dateStr, name, description]
        );
        inserted++;
      }
    }
    
    res.json({
      status: 'ok',
      year: targetYear,
      inserted,
      updated,
      total: inserted + updated
    });
  } catch (err) {
    console.error('Sync holidays error:', err);
    res.status(500).json({ 
      error: { code: 'SYNC_ERROR', message: err.message } 
    });
  }
});

// Get sync status
router.get('/sync-status', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT COUNT(*) as count, 
              MAX(synced_at) as last_sync
       FROM holidays
       WHERE synced_at IS NOT NULL`
    );
    
    res.json({
      status: 'ok',
      holidays_count: parseInt(result.rows[0].count),
      last_sync: result.rows[0].last_sync
    });
  } catch (err) {
    res.status(500).json({ error: { code: 'ERROR', message: err.message } });
  }
});

module.exports = router;
