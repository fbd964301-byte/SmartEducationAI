require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, 'public');

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');


  if (req.method === 'POST' && req.url === '/api/image') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 12000000) req.destroy();
    });

    req.on('end', async () => {
      try {
        const { image, mimeType, question } = JSON.parse(body);
        if (!image || !['image/jpeg','image/png','image/webp'].includes(mimeType)) {
          throw new Error('সঠিক JPG, PNG অথবা WEBP ছবি দিন।');
        }

        const response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': process.env.GEMINI_API_KEY
            },
            body: JSON.stringify({
              contents: [{
                parts: [
                  {
                    inlineData: {
                      mimeType,
                      data: image
                    }
                  },
                  {
                    text: 'তুমি Smart Education AI-এর শিক্ষক। ছবির প্রশ্নটি পড়ে বাংলায় সহজভাবে ধাপে ধাপে সমাধান করো। প্রশ্ন: ' + (question || 'ছবির প্রশ্নটি সমাধান করো।')
                  }
                ]
              }]
            })
          }
        );

        const data = await response.json();
        if (!response.ok) {
          console.error('Image API error:', data.error?.message);
          res.writeHead(response.status);
          return res.end(JSON.stringify({
            error: data.error?.message || 'ছবি বিশ্লেষণ করা যায়নি।'
          }));
        }

        const answer = data.candidates?.[0]?.content?.parts
          ?.map(p => p.text || '').join('\n');

        res.writeHead(200);
        res.end(JSON.stringify({answer: answer || 'ছবির উত্তর পাওয়া যায়নি।'}));

      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({error: e.message}));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/ask') {
    let body = '';

    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10000) req.destroy();
    });

    req.on('end', async () => {
      try {
        const { question, subject } = JSON.parse(body);

        if (!question || typeof question !== 'string' || question.length > 4000) {
          throw new Error('সঠিক প্রশ্ন লিখুন।');
        }

        const key = process.env.GEMINI_API_KEY;

        if (!key) throw new Error('API Key পাওয়া যায়নি।');

        const prompt =
          'তুমি Smart Education AI-এর একজন বন্ধুসুলভ শিক্ষক। ' +
          'বাংলা অথবা ইংরেজিতে সহজ ভাষায় উত্তর দেবে। ' +
          'গণিতের উত্তর ধাপে ধাপে বুঝিয়ে দেবে। ' +
          'শিক্ষার্থীর বিষয়: ' + (subject || 'সাধারণ শিক্ষা') +
          '\nপ্রশ্ন: ' + question;

        const response = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/interactions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key
            },
            body: JSON.stringify({
              model: 'gemini-3.8-flash',
              input: prompt,
              store: false
            })
          }
        );

        const data = await response.json();

        if (!response.ok) {
          console.error('Gemini API error:', data.error || data);
          res.writeHead(response.status);
          return res.end(JSON.stringify({
            error: data.error?.message || 'Gemini API অনুরোধ ব্যর্থ হয়েছে।'
          }));
        }

        const answer = (data.steps || [])
          .filter(step => step.type === 'model_output')
          .flatMap(step => step.content || [])
          .filter(part => part.type === 'text')
          .map(part => part.text)
          .join('\n');

        res.writeHead(200);
        res.end(JSON.stringify({
          answer: answer || 'কোনো উত্তর পাওয়া যায়নি।'
        }));

      } catch (error) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: error.message }));
      }
    });

    return;
  }

  if (req.method === 'GET') {
    const pathname = decodeURIComponent(req.url.split('?')[0]);
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    const target = path.resolve(root, file);

    if (!target.startsWith(root + path.sep)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    fs.readFile(target, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end('Not found');
      }

      res.writeHead(200, {
        'Content-Type': target.endsWith('.html')
          ? 'text/html; charset=utf-8'
          : 'application/octet-stream'
      });

      res.end(data);
    });

    return;
  }

  res.writeHead(405);
  res.end('Method not allowed');
});

server.listen(3000, '127.0.0.1', () => {
  console.log('Smart Education AI + Gemini চালু!');
  console.log('http://127.0.0.1:3000');
});
