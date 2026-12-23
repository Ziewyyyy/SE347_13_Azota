const {Pool} =require('pg');

const pool=new Pool({
    connectionString: process.env.DATABASE_URL,
})
module.exports = {
    query: (text,params) => pool.query(text,params),pool,
    async transaction(work) {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const result = await work(client);
            await client.query('COMMIT');
            return result;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
};
