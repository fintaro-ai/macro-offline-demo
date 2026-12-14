/**
 * The seeded agent teammate's account, in a module of its own so plain data
 * (the demo overview's cards) can name it without loading the seed.
 */
import { macroUserId } from '../store/ids';

export const NOVA_EMAIL = 'nova@agents.demo.invalid';
export const NOVA_USER_ID = macroUserId(NOVA_EMAIL);
