import {createPool} from '../src/persistence/pool.js';
const id=process.argv[2];if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id??''))throw new Error('Supply an existing account UUID.');
const pool=createPool();try{await pool.query('INSERT INTO researcher_accounts(account_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);console.log('Researcher access granted to the specified existing account.');}finally{await pool.end();}
