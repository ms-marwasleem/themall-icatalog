const https = require('https');
const data = JSON.stringify({ data: 'test' });
const options = {
  hostname: 'jsonblob.com',
  path: '/api/jsonBlob',
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }
};
const req = https.request(options, res => {
  console.log(`statusCode: ${res.statusCode}`);
  console.log(res.headers);
  res.on('data', d => process.stdout.write(d));
});
req.on('error', error => console.error(error));
req.write(data);
req.end();
