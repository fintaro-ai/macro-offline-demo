import{Ct as e,Jt as t,Rt as n,Wt as r,ft as i,gt as a,ht as o,kt as s,lt as c,vt as l}from"./vendor-1-DtNtgUFG.js";import{ct as u,zs as d}from"./startup-app-canvasRender-13-oNRZ9CNX.js";import{rl as f}from"./startup-app-canvasRender-6-W-30-jdf.js";import{t as p}from"./Bar-l6AKHtz0.js";import{Ji as m}from"./startup-app-canvasRender-3-Deqze2l0.js";import{Xn as h}from"./startup-app-canvasRender-2-DJefs0BD.js";import{dt as g}from"./vendor-13-n3WWn3O_.js";var _=e(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>]</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow p-2 overflow-auto">`),v=e(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Add panel">`),y=e(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Remove panel">`),b=e(`<div class="size-full p-2 overflow-auto border-b border-edge"><div class="text-xs text-ink/60 mb-2">TOP SECTION`),x=e(`<div class="size-full p-2 overflow-auto"><div class="text-xs text-ink/60 mb-2">BOTTOM SECTION`),S=e(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>] VERTICAL</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow overflow-hidden">`),C=e(`<div class="size-full flex flex-col"><div class="bg-surface size-full p-2"><div class="h-[95%] w-full">`),w=e(`<div class="p-2 text-sm w-2xl truncate">Resize Debug - Mixed Layout Test`),T=e(`<div>`);function E(e){return(()=>{var t=_(),i=t.firstChild,s=i.firstChild,f=s.firstChild,p=f.firstChild.nextSibling,g=p.nextSibling.nextSibling;g.nextSibling;var b=f.nextSibling,x=s.nextSibling,S=i.nextSibling;return o(s,n(d,{get targetType(){return e.entityType},theme:`monochrome`}),f),o(f,()=>e.index,p),o(f,()=>e.id,g),o(b,()=>e.title),o(x,(()=>{var t=a(()=>!!e.onClickAddPanel);return()=>t()&&(()=>{var t=v();return c(t,`click`,e.onClickAddPanel,!0),o(t,n(m,{class:`size-4`})),t})()})(),null),o(x,(()=>{var t=a(()=>!!e.onClickRemove);return()=>t()&&(()=>{var t=y();return c(t,`click`,e.onClickRemove,!0),o(t,n(h,{class:`size-4`})),t})()})(),null),o(S,n(u,{get initialValue(){return e.markdown},editable:()=>!0,focusOnMount:!0})),r(()=>l(t,`id`,e.id)),t})()}function D(e){return(()=>{var t=S(),i=t.firstChild,s=i.firstChild,p=s.firstChild,g=p.firstChild.nextSibling,_=g.nextSibling.nextSibling;_.nextSibling;var C=p.nextSibling,w=s.nextSibling,T=i.nextSibling;return o(s,n(d,{get targetType(){return e.entityType},theme:`monochrome`}),p),o(p,()=>e.index,g),o(p,()=>e.id,_),o(C,()=>e.title),o(w,(()=>{var t=a(()=>!!e.onClickAddPanel);return()=>t()&&(()=>{var t=v();return c(t,`click`,e.onClickAddPanel,!0),o(t,n(m,{class:`size-4`})),t})()})(),null),o(w,(()=>{var t=a(()=>!!e.onClickRemove);return()=>t()&&(()=>{var t=y();return c(t,`click`,e.onClickRemove,!0),o(t,n(h,{class:`size-4`})),t})()})(),null),o(T,n(f.Zone,{gutter:0,direction:`vertical`,get children(){return[n(f.Panel,{get id(){return`${e.id}-top`},minSize:100,get children(){var t=b();return t.firstChild,o(t,n(u,{get initialValue(){return e.markdownTop},editable:()=>!0,focusOnMount:!1}),null),t}}),n(f.Panel,{get id(){return`${e.id}-bottom`},minSize:100,get children(){var t=x();return t.firstChild,o(t,n(u,{get initialValue(){return e.markdownBottom},editable:()=>!0,focusOnMount:!1}),null),t}})]}})),r(()=>l(t,`id`,e.id)),t})()}var O=[{title:`Project Roadmap`,entityType:`project`,markdown:`# Project Roadmap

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

**Status**: Ready to merge`,hasVertical:!0}];function k(){let[e,r]=t(O.slice(0,2).map(e=>({...e,id:g(4)}))),i=()=>{let t=O.filter(t=>!e().some(e=>e.title===t.title));if(t.length>0){let e=t[Math.floor(Math.random()*t.length)];r(t=>[...t,{...e,id:g(4)}])}},c=e=>{r(t=>t.filter(t=>t.id!==e))};return(()=>{var t=C(),r=t.firstChild,l=r.firstChild;return o(t,n(p,{get left(){return w()},get center(){return T()}}),r),o(l,n(f.Zone,{gutter:8,direction:`horizontal`,get children(){return n(s,{get each(){return e()},children:(e,t)=>n(f.Panel,{get id(){return e.id},minSize:250,get children(){return a(()=>!!e.hasVertical)()?n(D,{get title(){return e.title},get entityType(){return e.entityType},get markdownTop(){return e.markdownTop},get markdownBottom(){return e.markdownBottom},onClickAddPanel:i,onClickRemove:()=>c(e.id),get index(){return t()},get id(){return e.id}}):n(E,{get title(){return e.title},get entityType(){return e.entityType},get markdown(){return e.markdown},onClickAddPanel:i,onClickRemove:()=>c(e.id),get index(){return t()},get id(){return e.id}})}})})}})),t})()}i([`click`]);export{k as default};