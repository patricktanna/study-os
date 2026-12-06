import {describe,it,expect} from 'vitest';
import {attemptOptionOrders,assertBankBalance,safeOptionOrder,optionOrderPolicy} from '../src/bankOptionOrder.js';
const q={options:['one','two','three','four'],correct_index:0};
describe('persistable bank option permutations',()=>{
 it.each([5,20,80,100])('balances %i newly drawn questions even if every source key is first',n=>{
  const questions=Array.from({length:n},()=>({...q})),orders=attemptOptionOrders(questions);
  const counts=[0,0,0,0];
  for(const order of orders){expect([...order].sort()).toEqual([0,1,2,3]);counts[order.indexOf(0)]++;}
  expect(Math.max(...counts)-Math.min(...counts)).toBeLessThanOrEqual(1);
 });
 it.each(['ถูกทุกข้อ','ไม่มีข้อใดถูก','all of the above','none of the above'])('keeps %s last without changing the answer',last=>{
  const question={...q,options:['one','two','three',last]};
  for(let i=0;i<20;i++)expect(safeOptionOrder(question)[3]).toBe(3);
 });
 it('does not mistake Thai words such as เกี่ยวข้องกับ for an option reference',()=>{
  expect(optionOrderPolicy({...q,options:['ความเกี่ยวข้องกับการตัดสินใจ','one','two','three']}).mode).toBe('shuffle');
 });
 it('preserves explicit references and rejects them for new publications',()=>{
  const question={...q,options:['one','two','three','ทั้ง ก และ ข']};
  expect(optionOrderPolicy(question).mode).toBe('fixed');
  expect(safeOptionOrder(question)).toEqual([0,1,2,3]);
  expect(()=>assertBankBalance([question],'test')).toThrow(/editorial review/);
 });
 it('rejects a pool above35%, accepting exactly35%',()=>{
  const bank=Array.from({length:20},(_,i)=>({...q,correct_index:i<7?0:1+(i%3)}));
  expect(()=>assertBankBalance(bank,'course')).not.toThrow();
  bank[7].correct_index=0;
  expect(()=>assertBankBalance(bank,'course')).toThrow(/35%/);
 });
});
