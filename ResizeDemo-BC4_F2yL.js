import{Nt as e,Ut as t,dt as n,it as r,pt as i,st as a,ut as o,vt as s,wt as c,zt as l}from"./vendor-1-Ciz2DD2k.js";import{Ds as u,Z as d}from"./startup-app-canvasRender-13-C6qD7Bbm.js";import{g as f}from"./startup-app-canvasRender-5-2tQZBOvn.js";import{t as p}from"./Bar-DtxtmhyZ.js";import{E as m,wr as h}from"./startup-app-canvasRender-2-DYnCkcEp.js";import{a as g}from"./vendor-13-Bu8Ejzt7.js";var _=s(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>]</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow p-2 overflow-auto">`),v=s(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Add panel">`),y=s(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Remove panel">`),b=s(`<div class="size-full p-2 overflow-auto border-b border-edge"><div class="text-xs text-ink/60 mb-2">TOP SECTION`),x=s(`<div class="size-full p-2 overflow-auto"><div class="text-xs text-ink/60 mb-2">BOTTOM SECTION`),S=s(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>] VERTICAL</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow overflow-hidden">`),C=s(`<div class="size-full flex flex-col"><div class="bg-surface size-full p-2"><div class="h-[95%] w-full">`),w=s(`<div class="p-2 text-sm w-2xl truncate">Resize Debug - Mixed Layout Test`),T=s(`<div>`);function E(t){return(()=>{var a=_(),s=a.firstChild,c=s.firstChild,f=c.firstChild,p=f.firstChild.nextSibling,g=p.nextSibling.nextSibling;g.nextSibling;var b=f.nextSibling,x=c.nextSibling,S=s.nextSibling;return o(c,e(u,{get targetType(){return t.entityType},theme:`monochrome`}),f),o(f,()=>t.index,p),o(f,()=>t.id,g),o(b,()=>t.title),o(x,(()=>{var i=n(()=>!!t.onClickAddPanel);return()=>i()&&(()=>{var n=v();return r(n,`click`,t.onClickAddPanel,!0),o(n,e(m,{class:`size-4`})),n})()})(),null),o(x,(()=>{var i=n(()=>!!t.onClickRemove);return()=>i()&&(()=>{var n=y();return r(n,`click`,t.onClickRemove,!0),o(n,e(h,{class:`size-4`})),n})()})(),null),o(S,e(d,{get initialValue(){return t.markdown},editable:()=>!0,focusOnMount:!0})),l(()=>i(a,`id`,t.id)),a})()}function D(t){return(()=>{var a=S(),s=a.firstChild,c=s.firstChild,p=c.firstChild,g=p.firstChild.nextSibling,_=g.nextSibling.nextSibling;_.nextSibling;var C=p.nextSibling,w=c.nextSibling,T=s.nextSibling;return o(c,e(u,{get targetType(){return t.entityType},theme:`monochrome`}),p),o(p,()=>t.index,g),o(p,()=>t.id,_),o(C,()=>t.title),o(w,(()=>{var i=n(()=>!!t.onClickAddPanel);return()=>i()&&(()=>{var n=v();return r(n,`click`,t.onClickAddPanel,!0),o(n,e(m,{class:`size-4`})),n})()})(),null),o(w,(()=>{var i=n(()=>!!t.onClickRemove);return()=>i()&&(()=>{var n=y();return r(n,`click`,t.onClickRemove,!0),o(n,e(h,{class:`size-4`})),n})()})(),null),o(T,e(f.Zone,{gutter:0,direction:`vertical`,get children(){return[e(f.Panel,{get id(){return`${t.id}-top`},minSize:100,get children(){var n=b();return n.firstChild,o(n,e(d,{get initialValue(){return t.markdownTop},editable:()=>!0,focusOnMount:!1}),null),n}}),e(f.Panel,{get id(){return`${t.id}-bottom`},minSize:100,get children(){var n=x();return n.firstChild,o(n,e(d,{get initialValue(){return t.markdownBottom},editable:()=>!0,focusOnMount:!1}),null),n}})]}})),l(()=>i(a,`id`,t.id)),a})()}var O=[{title:`Project Roadmap`,entityType:`project`,markdown:`# Project Roadmap

- Q1: Core features
- Q2: User testing
- Q3: Performance optimization`,markdownTop:`# Roadmap Overview

Strategic planning for 2024`,markdownBottom:`## Key Milestones

- ✅ MVP Launch
- 🔄 Beta Testing
- ⏳ Public Release`,hasVertical:!1},{title:`Team Chat & Notes`,entityType:`channel`,markdown:`# Team Discussion

**@john**: Hey team, how's the progress on the new feature?

**@sarah**: Almost done with the UI components!`,markdownTop:`# Live Chat

**@alice**: Morning everyone! 👋
**@bob**: Ready for standup?`,markdownBottom:`# Meeting Notes

## Action Items
- [ ] Review PR #123
- [ ] Update docs`,hasVertical:!0},{title:`API Documentation`,entityType:`md`,markdown:`# REST API Guide

## Authentication
Use Bearer tokens for all requests.

\`\`\`
Authorization: Bearer <token>
\`\`\``,markdownTop:`# API Reference

## Endpoints

### Authentication`,markdownBottom:'## Examples\n\n```curl\ncurl -H "Authorization: Bearer token" /api/users\n```',hasVertical:!1},{title:`Bug Report & Analysis`,entityType:`canvas`,markdown:`# Critical Bug Report

**Status**: Open
**Priority**: High

Users experiencing login issues on mobile devices.`,markdownTop:`# Bug #142

**Reporter**: @user123
**Status**: 🔴 Critical`,markdownBottom:`# Investigation

## Root Cause
Session timeout on mobile

## Fix
Update token refresh logic`,hasVertical:!0},{title:`Design System`,entityType:`write`,markdown:`# Component Library

## Colors
- Primary: #3B82F6
- Secondary: #6B7280
- Success: #10B981`,markdownTop:`# Design Tokens

## Brand Colors
- Primary: #3B82F6
- Secondary: #6B7280`,markdownBottom:`# Component Guidelines

## Button States
- Default
- Hover
- Active
- Disabled`,hasVertical:!1},{title:`Meeting & Tasks`,entityType:`pdf`,markdown:`# Weekly Standup

**Date**: March 15, 2024

## Agenda
1. Sprint review
2. Blockers
3. Next week planning`,markdownTop:`# Standup Notes

**Date**: March 15, 2024

## Attendees
- Alice, Bob, Carol`,markdownBottom:`# Action Items

- [ ] @alice: Fix login bug
- [ ] @bob: Update tests
- [ ] @carol: Review designs`,hasVertical:!0},{title:`User Feedback`,entityType:`chat`,markdown:`# Customer Reviews

⭐⭐⭐⭐⭐ "Amazing product!"

⭐⭐⭐⭐ "Great features, minor UI issues"

⭐⭐⭐⭐⭐ "Best tool I've used"`,markdownTop:`# Recent Reviews

⭐⭐⭐⭐⭐ "Love the new features!"`,markdownBottom:`# Feedback Analysis

## Positive
- Easy to use
- Great performance

## Areas for improvement
- Mobile UX`,hasVertical:!1},{title:`Database & Queries`,entityType:`project`,markdown:`# Database Design

\`\`\`sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  created_at TIMESTAMP
);
\`\`\``,markdownTop:`# Schema Design

\`\`\`sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255)
);
\`\`\``,markdownBottom:"# Common Queries\n\n```sql\n-- Get active users\nSELECT * FROM users WHERE active = true;\n```",hasVertical:!0},{title:`Performance Metrics`,entityType:`canvas`,markdown:`# Analytics Dashboard

📈 **Page Views**: 125K
📊 **Bounce Rate**: 32%
⚡ **Load Time**: 2.1s
👥 **Active Users**: 8.5K`,markdownTop:`# Current Metrics

📈 **Page Views**: 125K
⚡ **Load Time**: 2.1s`,markdownBottom:`# Targets & Goals

🎯 **Target Load Time**: <2.0s
🎯 **Target Bounce**: <30%`,hasVertical:!1},{title:`Code Review & Tests`,entityType:`md`,markdown:`# Pull Request #87

## Changes
- Fixed authentication bug
- Updated user profile UI
- Added unit tests

**Status**: Approved ✅`,markdownTop:`# PR #87 - Auth Fix

## Changes
- Fixed token refresh
- Updated UI components`,markdownBottom:`# Test Results

✅ All tests passing
✅ Coverage: 95%

**Status**: Ready to merge`,hasVertical:!0}];function k(){let[r,i]=t(O.slice(0,2).map(e=>({...e,id:g(4)}))),a=()=>{let e=O.filter(e=>!r().some(t=>t.title===e.title));if(e.length>0){let t=e[Math.floor(Math.random()*e.length)];i(e=>[...e,{...t,id:g(4)}])}},s=e=>{i(t=>t.filter(t=>t.id!==e))};return(()=>{var t=C(),i=t.firstChild,l=i.firstChild;return o(t,e(p,{get left(){return w()},get center(){return T()}}),i),o(l,e(f.Zone,{gutter:8,direction:`horizontal`,get children(){return e(c,{get each(){return r()},children:(t,r)=>e(f.Panel,{get id(){return t.id},minSize:250,get children(){return n(()=>!!t.hasVertical)()?e(D,{get title(){return t.title},get entityType(){return t.entityType},get markdownTop(){return t.markdownTop},get markdownBottom(){return t.markdownBottom},onClickAddPanel:a,onClickRemove:()=>s(t.id),get index(){return r()},get id(){return t.id}}):e(E,{get title(){return t.title},get entityType(){return t.entityType},get markdown(){return t.markdown},onClickAddPanel:a,onClickRemove:()=>s(t.id),get index(){return r()},get id(){return t.id}})}})})}})),t})()}a([`click`]);export{k as default};