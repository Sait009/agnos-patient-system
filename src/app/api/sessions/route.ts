import { NextResponse } from 'next/server';
import { store } from '@/lib/store';
import { v4 as uuidv4 } from 'uuid';

export async function GET() {
  return NextResponse.json(store.getAll());
}

export async function POST() {
  const session = store.create(uuidv4());
  return NextResponse.json(session, { status: 201 });
}
