/*
  파일명: /components/ui/pending/nearSection.ts
  기능: 자기 구획이 화면 근처에 왔는지 안쪽 부품에 알린다
  책임: 서버 HTML은 그대로 두고 자동 요청만 미룬다. 서버 액션은 한 줄로 처리돼,
        보이지 않는 구획의 요청이 앞서면 방금 누른 동작이 그 뒤로 밀린다.
        감싸지 않은 화면에서는 항상 참이라 곧바로 요청한다.
*/ // ------------------------------
"use client";

import { createContext, useContext } from "react";

export const NearSectionContext = createContext(true);

export const useNearSection = () => useContext(NearSectionContext);
