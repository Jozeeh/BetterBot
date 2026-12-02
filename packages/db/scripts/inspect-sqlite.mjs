import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(process.argv[2]);
const rows = db.prepare("select name from sqlite_master where type = 'table' order by name").all();
console.log(`Tablas: ${rows.length}`);
console.log(rows.map((row) => row.name).join(', '));
db.close();
