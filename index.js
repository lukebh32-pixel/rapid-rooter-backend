const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const sgMail = require('@sendgrid/mail');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Supabase
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Twilio
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

// SendGrid
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

// Save quote to database
app.post('/api/quotes', async (req, res) => {
  try {
    const quote = req.body;
    const { data, error } = await supabase.from('quotes').insert([quote]).select();
    if (error) throw error;
    res.json({ success: true, quote: data[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get all quotes
app.get('/api/quotes', async (req, res) => {
  try {
    const { data, error } = await supabase.from('quotes').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ success: true, quotes: data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update quote status
app.patch('/api/quotes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const { data, error } = await supabase.from('quotes').update({ status }).eq('id', id).select();
    if (error) throw error;
    res.json({ success: true, quote: data[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send quote via text and email
app.post('/api/send', async (req, res) => {
  const { quote, paymentLink } = req.body;
  const results = { sms: null, email: null };

  // Send text message
  if (quote.customer_phone) {
    try {
      await twilioClient.messages.create({
        body: `Hi ${quote.customer_name}! Rapid Rooter Drain Master sent you a quote for ${quote.job_type}. Total: $${quote.total.toFixed(2)}. ${paymentLink ? 'Pay here: ' + paymentLink : 'We will follow up shortly.'}  Questions? Call (559) 440-9314.`,
        from: process.env.TWILIO_PHONE,
        to: quote.customer_phone
      });
      results.sms = 'sent';
    } catch (err) {
      results.sms = 'failed: ' + err.message;
    }
  }

  // Send email
  if (quote.customer_email) {
    try {
      await sgMail.send({
        to: quote.customer_email,
        from: process.env.SENDGRID_FROM,
        subject: `Your Quote from Rapid Rooter Drain Master - $${quote.total.toFixed(2)}`,
        html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
            <div style="background:#CC0000;padding:24px;border-radius:12px 12px 0 0">
              <h1 style="color:white;margin:0;font-size:22px">Rapid Rooter Drain Master</h1>
              <p style="color:rgba(255,255,255,0.8);margin:4px 0 0">Fresno / Clovis, CA · (559) 440-9314</p>
            </div>
            <div style="background:#f9f9f9;padding:24px;border:1px solid #e2e2e2">
              <p style="font-size:16px;color:#333">Hi <strong>${quote.customer_name}</strong>,</p>
              <p style="color:#555">Thank you for choosing Rapid Rooter! Here is your quote:</p>
              <div style="background:white;border-radius:8px;padding:16px;margin:16px 0;border:1px solid #e2e2e2">
                <p style="margin:0 0 8px"><strong>Service:</strong> ${quote.job_type}</p>
                <p style="margin:0 0 8px"><strong>Address:</strong> ${quote.customer_address || 'N/A'}</p>
                <p style="margin:0 0 8px"><strong>Labor:</strong> $${quote.labor ? quote.labor.toFixed(2) : '0.00'}</p>
                <p style="margin:0 0 8px"><strong>Materials:</strong> $${quote.materials ? quote.materials.toFixed(2) : '0.00'}</p>
                <p style="margin:0;font-size:18px;color:#CC0000"><strong>Total: $${quote.total.toFixed(2)}</strong></p>
              </div>
              ${quote.notes ? `<p style="color:#555"><strong>Notes:</strong> ${quote.notes}</p>` : ''}
              ${paymentLink ? `
              <div style="text-align:center;margin:24px 0">
                <a href="${paymentLink}" style="background:#CC0000;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-size:16px;font-weight:600">Pay Now — $${quote.total.toFixed(2)}</a>
              </div>` : ''}
              <p style="color:#888;font-size:12px;margin-top:24px">Questions? Call us at (559) 440-9314. Thank you for your business!</p>
            </div>
            <div style="background:#222;padding:12px;border-radius:0 0 12px 12px;text-align:center">
              <p style="color:#888;font-size:11px;margin:0">Rapid Rooter Drain Master & Plumbing Experts · Fresno CA · Lic# CA-PLB-294812</p>
            </div>
          </div>
        `
      });
      results.email = 'sent';
    } catch (err) {
      results.email = 'failed: ' + err.message;
    }
  }

  res.json({ success: true, results });
});

// Health check
app.get('/', (req, res) => res.json({ status: 'Rapid Rooter backend running!' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));