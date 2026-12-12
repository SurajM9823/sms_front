// @vitest-environment jsdom
import {expect,it} from 'vitest';
import {navigationHref,pagePaths,readRoute} from './navigation';
it('gives every primary page its own round-trippable URL',()=>{
 expect(new Set(Object.values(pagePaths)).size).toBe(Object.keys(pagePaths).length);
 for(const section of Object.keys(pagePaths) as (keyof typeof pagePaths)[]){expect(readRoute(navigationHref(section))).toEqual({section,found:true})}
});
it('round-trips nested tabs and record details',()=>{
 for(const [section,tab] of [['employees','daily'],['sms','history'],['settings','roles'],['reports','sales'],['customers','inquiries'],['customers','followups'],['customers','overdue']] as const){expect(readRoute(navigationHref(section,tab))).toMatchObject({section,subTab:tab,found:true})}
 expect(readRoute('/projects/123')).toMatchObject({section:'projects',projectId:123,found:true});
 expect(readRoute('/work/123')).toMatchObject({section:'work',workId:123,found:true});
 expect(readRoute('/site-visits')).toMatchObject({section:'siteVisits',found:true});
 expect(readRoute('/calendar')).toMatchObject({section:'calendar',found:true});
 expect(readRoute('/sms/schedule')).toMatchObject({section:'sms',subTab:'schedule',found:true});
 expect(readRoute('/reports/performance?employee=11&view=records&metric=sales_value')).toMatchObject({section:'reports',subTab:'performance',found:true});
 expect(readRoute('/forms/4/design')).toMatchObject({section:'forms',customFormId:4,formMode:'design',found:true});
 expect(readRoute('/forms/4/report?version=2')).toMatchObject({section:'forms',customFormId:4,formMode:'report',found:true});
 expect(readRoute('/forms/submissions/12')).toMatchObject({section:'forms',submissionId:12,found:true});
 expect(readRoute(navigationHref('customers','sales','41'))).toMatchObject({section:'customers',selectedCustomerId:'41',subTab:'sales',found:true});
});
it('handles trailing slashes and rejects unsupported pages and IDs',()=>{
 expect(readRoute('/employees/daily/')).toMatchObject({section:'employees',subTab:'daily',found:true});
 for(const address of ['/unknown','/projects/abc','/projects/0','/settings/unknown'])expect(readRoute(address).found).toBe(false);
});
