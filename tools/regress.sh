#!/bin/bash
# 回帰の組（PLAN_v3.md 0章）をまとめて回す。使い方: tools/regress.sh <保存の置き場> [組: ude|shiro|daimyo|story|all]
# 物語の組（story）の保存 save_p3・save_p4・save_p5 は tools/mk_story_save.ts で作る（nanao・ato・michiru で止める）。save1569 も katoku で止めて作れる
# 保存の置き場には saveronin・savekou・savelead・save1569・savemy・savehomen・savefar と、e2e/save_kuni・save_hitto（e2e_ladder_setup.mjs が書く）を置く
S=$1; G=${2:-all}; O=$S/rg; mkdir -p $O; pass=0; fail=0; failed=""
run() { local name=$1; shift; if timeout 600 node "$@" > $O/$name.log 2>&1; then pass=$((pass+1)); echo "ok   $name"; else fail=$((fail+1)); failed="$failed $name"; echo "NG   $name ($(tail -3 $O/$name.log | tr '\n' ' ' | cut -c1-160))"; fi; }
if [ $G = ude ] || [ $G = all ]; then
  run ronin tools/e2e_ronin.mjs $S/saveronin.json $O
  run ashigaru tools/e2e_ashigaru.mjs $O
  run kumikake tools/e2e_kumikake.mjs $O
  run samurai tools/e2e_samurai.mjs $S/savekou.json $O
  run yoriko tools/e2e_yoriko.mjs $O
  run taba tools/e2e_taba.mjs $S/savekou.json $O
  run raikyaku tools/e2e_raikyaku.mjs $S/savekou.json $O
fi
if [ $G = shiro ] || [ $G = all ]; then
  run ryo tools/e2e_ryo.mjs $S/savemy.json $O
  run shutsujin tools/e2e_shutsujin.mjs $S/savefar.json $O
  run homen tools/e2e_homen.mjs $S/savehomen.json $O
  run homen3 tools/e2e_homen3.mjs $O
  run homen4 tools/e2e_homen4.mjs $O
  run fukushin tools/e2e_fukushin.mjs $O
  run gekoku tools/e2e_gekoku.mjs $O
  run rihan_hero tools/e2e_rihan_hero.mjs $S/savemy.json $O
  run ladder_setup tools/e2e_ladder_setup.mjs $S/e2e
fi
if [ $G = daimyo ] || [ $G = all ]; then
  run e2e tools/e2e.mjs $O
  run story2 tools/e2e_story2.mjs $S/save1569.json $O
  run teh tools/e2e_teh.mjs $S/save1569.json $O
  run ban3 tools/e2e_ban3.mjs $O
  run okuru tools/e2e_okuru.mjs $O
  run daiyaku tools/e2e_daiyaku.mjs $O
fi
if [ $G = story ] || [ $G = all ]; then
  run story3 tools/e2e_story3.mjs $S/save_p3.json $O
  run story4 tools/e2e_story4.mjs $S/save_p4.json $O
  run story5 tools/e2e_story5.mjs $S/save_p5.json $O
  run teh_ryo tools/e2e_teh_ryo.mjs $S/save_p4.json $O
fi
echo "pass $pass fail $fail:$failed"
