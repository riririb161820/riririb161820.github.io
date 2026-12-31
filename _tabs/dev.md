---
layout: page
title: 개발 기록
description: 블로그 자동화, 네이버 블로그, 인스타그램 API, 맥 자동 실행까지 문제와 원인, 해결 과정을 적은 글.
permalink: /dev/
dev: true
order: 1
---
이 주소가 개발 블로그였을 때 쓴 글입니다. 글 주소는 그대로입니다.

<ul class="posts">
{% for p in site.posts %}<li><time datetime="{{ p.date | date: '%Y-%m-%d' }}">{{ p.date | date: '%Y.%-m.%-d' }}</time><a href="{{ p.url }}">{{ p.title }}</a></li>
{% endfor %}</ul>
