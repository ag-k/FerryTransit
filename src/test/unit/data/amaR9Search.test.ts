import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildBusTripsForRoute, toAmaBusStopCode, type BusSearchFeed } from '@/utils/gtfsBusTimetable'
const feed: BusSearchFeed = JSON.parse(readFileSync('gtfs/public-data/data/bus-search/ama.json', 'utf8'))
function search(a:string,b:string,date:string) {
 return buildBusTripsForRoute(feed,toAmaBusStopCode(a+'_01'),toAmaBusStopCode(b+'_01'),date)
}
const hours = (r:ReturnType<typeof search>, dep:string, arr:string) => r.some(x=>x.departureTime===dep && x.arrivalTime===arr)
describe('R9 published-data candidate actual route search',()=>{
 for (const date of ['2027-01-02','2027-01-03','2027-01-11','2027-03-06','2027-08-11','2027-09-04']) {
  it(date+' holiday 07:00 municipal office bus to Saki / terminal',()=>{
   expect(hours(search('111','206',date),'07:00','07:33')).toBe(true)
   expect(hours(search('111','126',date),'07:00','08:05')).toBe(true)
   expect(search('111','115',date).some(x=>x.departureTime==='07:00')).toBe(false)
   expect(hours(search('111','206',date),'07:00','07:57')).toBe(false)
  })
 }
 for (const date of ['2027-03-06','2027-08-11','2027-08-15']) {
  it(date+' summer holiday morning has no clinic stops',()=>{
   expect(hours(search('126','112',date),'08:10','08:16')).toBe(true)
   expect(hours(search('126','125',date),'08:10','09:22')).toBe(true)
   expect(search('126','113',date).some(x=>x.departureTime==='08:10')).toBe(false)
  })
 }
 it('winter weekday and holiday boundaries from ferry terminal',()=>{
  expect(hours(search('126','206','2027-01-02'),'08:15','08:36')).toBe(true)
  expect(hours(search('126','206','2027-01-04'),'08:10','08:36')).toBe(true)
  expect(hours(search('126','113','2027-01-04'),'08:10','08:16')).toBe(true)
  expect(search('126','206','2027-01-01')).toHaveLength(0)
 })
 it('Jan 2 Toyoda is suspended, Jan 3 resumes, and the Ama line remains unchanged',()=>{
  for (const [from,to] of [['126','100'],['100','126']]) {
   expect(search(from!,to!,'2027-01-01')).toHaveLength(0)
   expect(search(from!,to!,'2027-01-02')).toHaveLength(0)
   expect(search(from!,to!,'2027-01-03').length).toBeGreaterThan(0)
   expect(search(from!,to!,'2027-01-04').length).toBeGreaterThan(0)
  }
  expect(hours(search('126','206','2027-01-02'),'08:15','08:36')).toBe(true)
 })
 it('only Jan 2 is removed from the 2027 Toyoda PDF period; Ama is unaffected',()=>{
  for(let i=0;i<365;i++){
   const date=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10)
   expect(search('126','100',date).length>0, date).toBe(i>1)
   expect(search('126','206',date).length>0, date).toBe(i>0)
  }
 })
})
describe('R9 additional visually-verified endpoint and direction regressions',()=>{
 for(const date of ['2027-01-04','2027-03-01','2027-08-10','2027-09-01']) {
  it(date+' morning Saki port before Saki entrance and afternoon terminates at port',()=>{
   expect(hours(search('207','206',date),'07:26','07:33')).toBe(true)
   expect(hours(search('207','205',date),'07:26','07:34')).toBe(true)
   expect(hours(search('111','126',date),'15:35','16:58')).toBe(true)
   expect(hours(search('111','206',date),'15:35','16:14')).toBe(true)
   expect(hours(search('111','126',date),'15:35','15:50')).toBe(true)
  })
 }
 for(const date of ['2027-01-02','2027-08-11','2027-09-04']) {
  it(date+' holiday last stop ferry terminal 16:57',()=>{
   expect(hours(search('111','126',date),'15:35','16:57')).toBe(true)
  })
 }
})
 describe('combined candidate current R8 winter data',()=>{
  it('December 26/27 actual holiday morning and afternoon endpoints',()=>{
   for(const date of ['2026-12-26','2026-12-27']){
    expect(hours(search('111','206',date),'07:00','07:33')).toBe(true)
    expect(hours(search('111','126',date),'07:00','08:05')).toBe(true)
    expect(hours(search('111','126',date),'15:35','16:57')).toBe(true)
   }
  })
  it('December 28/31 weekday stops',()=>{
   for(const date of ['2026-12-28','2026-12-31']){
    expect(hours(search('207','206',date),'07:26','07:33')).toBe(true)
    expect(hours(search('207','205',date),'07:26','07:34')).toBe(true)
    expect(hours(search('111','126',date),'15:35','16:58')).toBe(true)
   }
  })
 })
