import Fastify from 'fastify';
import cors from '@fastify/cors';

const app = Fastify({ logger: true });

app.register(cors, { origin: true });

app.get('/health', async () => {
  return { status: 'ok', service: 'channel-simulator' };
});

// POST /send route will be implemented in Stage 7
app.post('/send', async (request, reply) => {
  return reply.status(501).send({ error: 'Not implemented until Stage 7' });
});

const start = async () => {
  try {
    await app.listen({ port: parseInt(process.env.PORT || '3002'), host: '0.0.0.0' });
    console.log('Channel Simulator running on port 3002');
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
