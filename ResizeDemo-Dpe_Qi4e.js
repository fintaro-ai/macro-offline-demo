import{At as e,Et as t,G as n,J as r,Q as i,Z as a,at as o,bt as s,dt as c,et as l}from"./vendor-1-Ai9ceVkF.js";import{js as u,tt as d}from"./startup-app-canvasRender-13-DCLnPh85.js";import{n as f}from"./startup-app-canvasRender-5-DMWNfwr2.js";import{t as p}from"./Bar-cllrdVt2.js";import{g as m,hr as h}from"./startup-app-canvasRender-2-lESpixjo.js";import{a as g}from"./vendor-13-BmnFam62.js";var _=o(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>]</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow p-2 overflow-auto">`),v=o(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Add panel">`),y=o(`<button class="p-1 rounded hover:bg-accent/10 group-focus-within:hover:bg-accent/10"title="Remove panel">`),b=o(`<div class="size-full p-2 overflow-auto border-b border-edge"><div class="text-xs text-ink/60 mb-2">TOP SECTION`),x=o(`<div class="size-full p-2 overflow-auto"><div class="text-xs text-ink/60 mb-2">BOTTOM SECTION`),S=o(`<div class="size-full bg-surface flex overflow-hidden flex-col border border-edge focus-within:border-accent ring-inset focus-within:ring-2 focus-within:ring-accent group"><div class="bg-edge flex-0 p-2 text-ink flex items-center justify-between group-focus-within:bg-accent group-focus-within:text-surface"><div class="flex items-center gap-2"><div class=font-mono>[<!>-<!>] VERTICAL</div><div class=truncate></div></div><div class="flex items-center gap-1"></div></div><div class="grow overflow-hidden">`),C=o(`<div class="size-full flex flex-col"><div class="bg-surface size-full p-2"><div class="h-[95%] w-full">`),w=o(`<div class="p-2 text-sm w-2xl truncate">Resize Debug - Mixed Layout Test`),T=o(`<div>`);function E(e){return(()=>{var r=_(),o=r.firstChild,c=o.firstChild,f=c.firstChild,p=f.firstChild.nextSibling,g=p.nextSibling.nextSibling;g.nextSibling;var b=f.nextSibling,x=c.nextSibling,S=o.nextSibling;return a(c,s(u,{get targetType(){return e.entityType},theme:`monochrome`}),f),a(f,()=>e.index,p),a(f,()=>e.id,g),a(b,()=>e.title),a(x,(()=>{var t=i(()=>!!e.onClickAddPanel);return()=>t()&&(()=>{var t=v();return n(t,`click`,e.onClickAddPanel,!0),a(t,s(m,{class:`size-4`})),t})()})(),null),a(x,(()=>{var t=i(()=>!!e.onClickRemove);return()=>t()&&(()=>{var t=y();return n(t,`click`,e.onClickRemove,!0),a(t,s(h,{class:`size-4`})),t})()})(),null),a(S,s(d,{get initialValue(){return e.markdown},editable:()=>!0,focusOnMount:!0})),t(()=>l(r,`id`,e.id)),r})()}function D(e){return(()=>{var r=S(),o=r.firstChild,c=o.firstChild,p=c.firstChild,g=p.firstChild.nextSibling,_=g.nextSibling.nextSibling;_.nextSibling;var C=p.nextSibling,w=c.nextSibling,T=o.nextSibling;return a(c,s(u,{get targetType(){return e.entityType},theme:`monochrome`}),p),a(p,()=>e.index,g),a(p,()=>e.id,_),a(C,()=>e.title),a(w,(()=>{var t=i(()=>!!e.onClickAddPanel);return()=>t()&&(()=>{var t=v();return n(t,`click`,e.onClickAddPanel,!0),a(t,s(m,{class:`size-4`})),t})()})(),null),a(w,(()=>{var t=i(()=>!!e.onClickRemove);return()=>t()&&(()=>{var t=y();return n(t,`click`,e.onClickRemove,!0),a(t,s(h,{class:`size-4`})),t})()})(),null),a(T,s(f.Zone,{gutter:0,direction:`vertical`,get children(){return[s(f.Panel,{get id(){return`${e.id}-top`},minSize:100,get children(){var t=b();return t.firstChild,a(t,s(d,{get initialValue(){return e.markdownTop},editable:()=>!0,focusOnMount:!1}),null),t}}),s(f.Panel,{get id(){return`${e.id}-bottom`},minSize:100,get children(){var t=x();return t.firstChild,a(t,s(d,{get initialValue(){return e.markdownBottom},editable:()=>!0,focusOnMount:!1}),null),t}})]}})),t(()=>l(r,`id`,e.id)),r})()}var O=[{title:`Project Roadmap`,entityType:`project`,markdown:`# Project Roadmap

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

**Status**: Ready to merge`,hasVertical:!0}];function k(){let[t,n]=e(O.slice(0,2).map(e=>({...e,id:g(4)}))),r=()=>{let e=O.filter(e=>!t().some(t=>t.title===e.title));if(e.length>0){let t=e[Math.floor(Math.random()*e.length)];n(e=>[...e,{...t,id:g(4)}])}},o=e=>{n(t=>t.filter(t=>t.id!==e))};return(()=>{var e=C(),n=e.firstChild,l=n.firstChild;return a(e,s(p,{get left(){return w()},get center(){return T()}}),n),a(l,s(f.Zone,{gutter:8,direction:`horizontal`,get children(){return s(c,{get each(){return t()},children:(e,t)=>s(f.Panel,{get id(){return e.id},minSize:250,get children(){return i(()=>!!e.hasVertical)()?s(D,{get title(){return e.title},get entityType(){return e.entityType},get markdownTop(){return e.markdownTop},get markdownBottom(){return e.markdownBottom},onClickAddPanel:r,onClickRemove:()=>o(e.id),get index(){return t()},get id(){return e.id}}):s(E,{get title(){return e.title},get entityType(){return e.entityType},get markdown(){return e.markdown},onClickAddPanel:r,onClickRemove:()=>o(e.id),get index(){return t()},get id(){return e.id}})}})})}})),e})()}r([`click`]);export{k as default};