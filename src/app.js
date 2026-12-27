import path from 'node:path';
import express from 'express';
import { errorHandler, notFound } from './errors.js';
import choices from './routes/choices.js';
import plays from './routes/plays.js';
import scenes from './routes/scenes.js';
import stories from './routes/stories.js';
import transfer from './routes/transfer.js';

export const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(import.meta.dirname, '../public')));

app.use('/api', stories);
app.use('/api', scenes);
app.use('/api', choices);
app.use('/api', plays);
app.use('/api', transfer);

// these two go last, in this order
app.use(notFound);
app.use(errorHandler);
