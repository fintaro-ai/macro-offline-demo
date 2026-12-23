import{Ct as e,J as t,Nt as n,Z as r,ct as i,et as a,kt as o,mt as s,rt as c,tt as l}from"./vendor-1-Bjw7c5lg.js";import{Lc as u,on as d}from"./startup-app-canvasRender-13-B9RpzogA.js";import{Os as f}from"./startup-app-canvasRender-6-DDvYxS5x.js";import{t as p}from"./Bar-CQZX4M8x.js";import{yr as m}from"./startup-app-canvasRender-3-CbTKV_DH.js";import{Xt as h}from"./startup-app-canvasRender-2-DV6Mj7Aj.js";import{a as g}from"./vendor-13-B8DnPBMm.js";var _=i(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>]</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow p-2 overflow-auto">`),v=i(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Add panel">`),y=i(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Remove panel">`),b=i(`<div class="size-full p-2 overflow-auto border-b border-edge"><div class="text-xs text-ink/60 mb-2">TOP SECTION`),x=i(`<div class="size-full p-2 overflow-auto"><div class="text-xs text-ink/60 mb-2">BOTTOM SECTION`),S=i(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>] VERTICAL</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow overflow-hidden">`),C=i(`<div class="size-full flex flex-col"><div class="bg-surface size-full p-2"><div class="h-[95%] w-full">`),w=i(`<div class="p-2 text-sm w-2xl truncate">Resize Debug - Mixed Layout Test`),T=i(`<div>`);function E(n){return(()=>{var r=_(),i=r.firstChild,s=i.firstChild,f=s.firstChild,p=f.firstChild.nextSibling,g=p.nextSibling.nextSibling;g.nextSibling;var b=f.nextSibling,x=s.nextSibling,S=i.nextSibling;return a(s,e(u,{get targetType(){return n.entityType},theme:`monochrome`}),f),a(f,()=>n.index,p),a(f,()=>n.id,g),a(b,()=>n.title),a(x,(()=>{var r=l(()=>!!n.onClickAddPanel);return()=>r()&&(()=>{var r=v();return t(r,`click`,n.onClickAddPanel,!0),a(r,e(m,{class:`size-4`})),r})()})(),null),a(x,(()=>{var r=l(()=>!!n.onClickRemove);return()=>r()&&(()=>{var r=y();return t(r,`click`,n.onClickRemove,!0),a(r,e(h,{class:`size-4`})),r})()})(),null),a(S,e(d,{get initialValue(){return n.markdown},editable:()=>!0,focusOnMount:!0})),o(()=>c(r,`id`,n.id)),r})()}function D(n){return(()=>{var r=S(),i=r.firstChild,s=i.firstChild,p=s.firstChild,g=p.firstChild.nextSibling,_=g.nextSibling.nextSibling;_.nextSibling;var C=p.nextSibling,w=s.nextSibling,T=i.nextSibling;return a(s,e(u,{get targetType(){return n.entityType},theme:`monochrome`}),p),a(p,()=>n.index,g),a(p,()=>n.id,_),a(C,()=>n.title),a(w,(()=>{var r=l(()=>!!n.onClickAddPanel);return()=>r()&&(()=>{var r=v();return t(r,`click`,n.onClickAddPanel,!0),a(r,e(m,{class:`size-4`})),r})()})(),null),a(w,(()=>{var r=l(()=>!!n.onClickRemove);return()=>r()&&(()=>{var r=y();return t(r,`click`,n.onClickRemove,!0),a(r,e(h,{class:`size-4`})),r})()})(),null),a(T,e(f.Zone,{gutter:0,direction:`vertical`,get children(){return[e(f.Panel,{get id(){return`${n.id}-top`},minSize:100,get children(){var t=b();return t.firstChild,a(t,e(d,{get initialValue(){return n.markdownTop},editable:()=>!0,focusOnMount:!1}),null),t}}),e(f.Panel,{get id(){return`${n.id}-bottom`},minSize:100,get children(){var t=x();return t.firstChild,a(t,e(d,{get initialValue(){return n.markdownBottom},editable:()=>!0,focusOnMount:!1}),null),t}})]}})),o(()=>c(r,`id`,n.id)),r})()}var O=[{title:`Project Roadmap`,entityType:`project`,markdown:`# Project Roadmap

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

**Status**: Ready to merge`,hasVertical:!0}];function k(){let[t,r]=n(O.slice(0,2).map(e=>({...e,id:g(4)}))),i=()=>{let e=O.filter(e=>!t().some(t=>t.title===e.title));if(e.length>0){let t=e[Math.floor(Math.random()*e.length)];r(e=>[...e,{...t,id:g(4)}])}},o=e=>{r(t=>t.filter(t=>t.id!==e))};return(()=>{var n=C(),r=n.firstChild,c=r.firstChild;return a(n,e(p,{get left(){return w()},get center(){return T()}}),r),a(c,e(f.Zone,{gutter:8,direction:`horizontal`,get children(){return e(s,{get each(){return t()},children:(t,n)=>e(f.Panel,{get id(){return t.id},minSize:250,get children(){return l(()=>!!t.hasVertical)()?e(D,{get title(){return t.title},get entityType(){return t.entityType},get markdownTop(){return t.markdownTop},get markdownBottom(){return t.markdownBottom},onClickAddPanel:i,onClickRemove:()=>o(t.id),get index(){return n()},get id(){return t.id}}):e(E,{get title(){return t.title},get entityType(){return t.entityType},get markdown(){return t.markdown},onClickAddPanel:i,onClickRemove:()=>o(t.id),get index(){return n()},get id(){return t.id}})}})})}})),n})()}r([`click`]);export{k as default};