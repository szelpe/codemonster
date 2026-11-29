// A tiny static server for trying Code Monster locally, with no packages
// to install. Serves the repo folder:
//
//   node tools/serve.js [port]      then open http://localhost:8080/
//
// Any static server works just as well; this one also sends the right type
// for the .webm voice clips.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = +process.argv[2] || 8080;
const types = {
	'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
	'.ico': 'image/x-icon', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
	'.webm': 'audio/webm', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

http.createServer(function (req, res) {
	var file = path.join(root, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
	if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
	fs.stat(file, function (err, stat) {
		if (!err && stat.isDirectory()) { file = path.join(file, 'index.html'); }
		fs.readFile(file, function (err2, data) {
			if (err2) { res.writeHead(404); return res.end('Not found'); }
			res.writeHead(200, {
				'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
				'Cache-Control': 'no-cache',
			});
			res.end(data);
		});
	});
}).listen(port, function () {
	console.log('Code Monster at http://localhost:' + port + '/');
});
