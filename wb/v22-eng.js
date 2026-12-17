/* ============================================================
 * PMC 个人智能工作台 V2.2 · 英语学习中心增强模块 (v22-eng.js)
 * 1) 免费素材入库：单词 / 短语 / 供应链术语 / 场景短文
 *    来源：GB/T 18354《物流术语》中英对照（国标，公开）
 *          NGSL / BSL（New General Service List，CC 授权可商用）
 *          场景短文为按 A2–B1 难度原创，不复制任何受版权保护的文章
 * 2) 新增页面：打字默写（短语 / 术语 / 单词 / 文章句子），
 *    支持逐题判分、逐词对照、错题自动进错词本、成绩归档
 * 依赖：app.js(PMC_CORE) → v22-nav.js → v22-store.js → v22-pages.js
 * ============================================================ */
(()=>{
  const C=()=>window.PMC_CORE,N=()=>window.PMCV22,S=()=>window.PMCSTORE;
  const I=window.PMCICONS||{};
  const esc=s=>S().esc(s),db=()=>S().db(),save=(o)=>S().save(o),toast=m=>S().toast(m);
  const uid=p=>S().uid(p),T=()=>S().TODAY(),today=T;
  const $=s=>document.querySelector(s);
  const R=(id,g,t,fn,extra={})=>N().registerPage(id,{group:g,title:t,render:fn,...extra});
  const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
  const empty=(t,sub)=>`<div class="empty"><b>${esc(t)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
  const head=(t,s)=>C().head(t,s);
  const addDays=(n)=>{const d=new Date(T()+'T00:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};

  /* ==================== 一、免费素材数据 ==================== */
  /* 单词：取自 NGSL / BSL 高频商务词，释义与例句自撰 */
  const WORDS=[
    ['schedule','日程；排程','We need to update the production schedule.'],
    ['deadline','截止期限','The deadline for the quotation is Friday.'],
    ['priority','优先级','This order is our top priority this week.'],
    ['approval','审批','The change needs approval from the project manager.'],
    ['capacity','产能','Our capacity is fully booked in December.'],
    ['forecast','预测','The sales forecast changed by ten percent.'],
    ['inventory','库存','Inventory is higher than the target level.'],
    ['shipment','出货；货运','The shipment will leave the port on Monday.'],
    ['supplier','供应商','The supplier confirmed the new lead time.'],
    ['quotation','报价','Please send us your quotation for 500 units.'],
    ['invoice','发票','The invoice was sent to the finance team.'],
    ['contract','合同','Both sides signed the contract last week.'],
    ['negotiation','谈判','The price is still under negotiation.'],
    ['budget','预算','The project is still within budget.'],
    ['efficiency','效率','The new layout improved line efficiency.'],
    ['quality','质量','Quality issues were found in the first article.'],
    ['defect','缺陷','We found three defects in the sample.'],
    ['warranty','保修','The product has a one-year warranty.'],
    ['milestone','里程碑','The pilot run is a key milestone.'],
    ['resource','资源','We do not have enough resources this month.'],
    ['coordinate','协调','I coordinate with sales and engineering every day.'],
    ['escalate','升级上报','Please escalate the issue to the plant manager.'],
    ['clarify','澄清','Let me clarify the requirement with the customer.'],
    ['confirm','确认','Please confirm the quantity by email.'],
    ['monitor','监控；跟踪','We monitor the delivery status every day.'],
    ['deliver','交付','The factory will deliver the goods next Tuesday.'],
    ['expedite','加快；催办','Could you expedite the material preparation?'],
    ['allocate','分配','We allocated two lines for this project.'],
    ['sufficient','充足的','Is the stock sufficient for the pilot run?'],
    ['urgent','紧急的','This is an urgent request from the customer.']
  ];
  /* 短语：PMC 日常动作用语，自撰 */
  const PHRASES=[
    ['follow up with the supplier','跟进供应商','Please follow up with the supplier about the new lead time.'],
    ['confirm the delivery date','确认交期','I need to confirm the delivery date before Friday.'],
    ['expedite the shipment','催货；加急出货','Can we expedite the shipment by one week?'],
    ['pull in the schedule','把排程提前','The customer asked us to pull in the schedule by five days.'],
    ['push out the schedule','把排程往后推','We had to push out the schedule because of the material shortage.'],
    ['ramp up production','提产','We will ramp up production next month.'],
    ['catch up on the backlog','追赶积压订单','The team worked overtime to catch up on the backlog.'],
    ['run out of stock','断料；缺货','We will run out of stock in two weeks.'],
    ['keep sb. posted','随时同步进展','Please keep me posted on the sample status.'],
    ['get back to sb.','回复某人','I will get back to you with the price tomorrow.'],
    ['work around the clock','连轴转；通宵赶工','The line worked around the clock to meet the deadline.'],
    ['sign off on sth.','审批通过','The manager signed off on the change request.'],
    ['in line with','与……一致','The plan is in line with the sales forecast.'],
    ['ahead of schedule','提前于计划','The pilot run finished ahead of schedule.'],
    ['behind schedule','落后于计划','The project is two days behind schedule.'],
    ['on short notice','临时通知','The customer changed the order on short notice.'],
    ['under warranty','在保修期内','The motor was replaced because it was still under warranty.'],
    ['out of scope','超出范围','This request is out of scope for the current project.']
  ];
  /* 术语：中英对照取自 GB/T 18354《物流术语》及行业通用说法 */
  const TERMS=[
    ['lead time','前置期；交期','The lead time for this connector is four weeks.'],
    ['safety stock','安全库存','Safety stock covers one week of demand.'],
    ['cycle stock','经常库存','Cycle stock is planned by the order quantity.'],
    ['cross-docking','越库；直接换装','Cross-docking reduces warehouse handling.'],
    ['vendor managed inventory (VMI)','供应商管理库存','VMI means the supplier checks our stock level.'],
    ['just-in-time (JIT)','准时制','JIT delivery needs a stable schedule.'],
    ['bill of materials (BOM)','物料清单','The BOM was updated after the design change.'],
    ['work in progress (WIP)','在制品','WIP is too high on the SMT line.'],
    ['finished goods','成品','Finished goods are stored in the distribution center.'],
    ['raw material','原材料','Raw material price went up by five percent.'],
    ['purchase order (PO)','采购订单','We raised a purchase order for 2,000 units.'],
    ['request for quotation (RFQ)','询价单','The RFQ was sent to three suppliers.'],
    ['delivery note','送货单','Please sign the delivery note when the truck arrives.'],
    ['packing list','装箱单','The packing list shows 24 cartons in total.'],
    ['bill of lading (B/L)','提单','The original bill of lading is required for customs.'],
    ['free on board (FOB)','装运港船上交货','The price is quoted on an FOB basis.'],
    ['cost and freight (CFR)','成本加运费','We bought the goods on CFR terms.'],
    ['cost, insurance and freight (CIF)','成本加保险费加运费','CIF includes insurance to the destination port.'],
    ['letter of credit (L/C)','信用证','The customer opened a letter of credit last week.'],
    ['third-party logistics (3PL)','第三方物流','A 3PL provider runs our warehouse.'],
    ['bonded warehouse','保税仓库','The goods are stored in a bonded warehouse.'],
    ['customs clearance','清关','Customs clearance took two extra days.'],
    ['first article inspection (FAI)','首件检验','FAI was passed before the pilot run.'],
    ['pilot run','试产','The pilot run is planned for next week.'],
    ['mass production','量产','Mass production starts after the design freeze.'],
    ['capacity utilization','产能利用率','Capacity utilization reached 92 percent last month.'],
    ['forecast accuracy','预测准确率','Forecast accuracy dropped in the third quarter.'],
    ['inventory turnover','库存周转率','Inventory turnover improved after the VMI project.'],
    ['order fulfillment','订单履行','Order fulfillment time was cut to 24 hours.'],
    ['reverse logistics','回收物流','Reverse logistics handles returned goods.']
  ];
  /* 场景短文：原创 A2–B1，逐句中英对照，供默写使用 */
  const ESSAYS=[
    {title:'A Sample Follow-up｜样品跟进',scene:'样品跟进',level:'A2-B1',
     sentences:[
      ['I received a new sample request from the customer on Monday.','周一我收到了客户的新样品需求。'],
      ['The sample needs a new connector, so I asked the supplier for the lead time.','这个样品需要一个新连接器，所以我向供应商问了交期。'],
      ['The supplier said four weeks, which is too long for the customer.','供应商说需要四周，对客户来说太长了。'],
      ['I proposed using the existing connector for the first build.','我建议首次打样先用现有连接器。']
     ]},
    {title:'A Material Shortage｜缺料处理',scene:'缺料处理',level:'A2-B1',
     sentences:[
      ['We found a shortage of two components on Wednesday.','周三我们发现两种物料短缺。'],
      ['The line will stop on Friday if the material does not arrive.','如果物料不到，周五产线就会停线。'],
      ['I checked the safety stock and it covers only one day.','我查了安全库存，只够一天。'],
      ['I asked purchasing to expedite the shipment and told the customer about the risk.','我让采购催货，并把风险告知了客户。']
     ]},
    {title:'Confirming a Delivery Date｜确认交期',scene:'交期确认',level:'A2-B1',
     sentences:[
      ['The customer asked us to pull in the delivery date by one week.','客户要求我们把交期提前一周。'],
      ['I checked the capacity with the production team.','我和生产团队核对了产能。'],
      ['We can ship sixty percent on time, but the rest needs two more days.','我们可以在原交期出六成，剩下的要多两天。'],
      ['I sent the new plan to the customer and waited for approval.','我把新方案发给客户，等待确认。']
     ]},
    {title:'The Monthly Forecast Meeting｜月度预测会议',scene:'月度会议',level:'A2-B1',
     sentences:[
      ['Every month we review the sales forecast with the sales team.','每月我们和销售团队一起评审销售预测。'],
      ['We compare the forecast with the capacity and the material plan.','我们把预测与产能、物料计划做对比。'],
      ['If the gap is too large, we ask for more resources.','如果缺口太大，我们就申请更多资源。'],
      ['After the meeting, I update the action list and keep everyone posted.','会后我更新行动项清单，并同步给所有人。']
     ]},
    {title:'A Supplier Visit｜供应商走访',scene:'供应商管理',level:'A2-B1',
     sentences:[
      ['Last week I visited a new supplier with the quality engineer.','上周我和质量工程师走访了一家新供应商。'],
      ['We checked the production line and the inspection process.','我们看了产线和检验流程。'],
      ['The supplier showed us their capacity plan for next year.','供应商给我们看了明年的产能计划。'],
      ['We will start a small trial order before mass production.','量产前我们会先下一个小的试单。']
     ]}
  ];
  /* ===== 第二批素材：从公开免费资源整理（详见 SRC2 的来源与许可） ===== */
  /* 单词：NGSL 1.2 / BSL 高频词（CC BY-SA 4.0），释义与例句自撰 */
  const WORDS2=[
    ['ability','能力','She has the ability to lead the project.','B1'],
    ['accept','接受','We accept the new lead time.','A2'],
    ['account','客户；账户','This account buys four models.','B1'],
    ['achieve','达成','We achieved the monthly target.','B1'],
    ['adapt','适应；调整','We must adapt the plan to the new volume.','B1'],
    ['adjust','调整','Please adjust the quantity to eight hundred.','B1'],
    ['advantage','优势','Fast delivery is our main advantage.','B1'],
    ['advise','建议','I advise you to check the drawing first.','B1'],
    ['affect','影响','The delay will affect the launch date.','B1'],
    ['agree','同意','Both sides agree on the price.','A2'],
    ['allow','允许','The system allows two approvers.','B1'],
    ['amount','金额；数量','The amount is under ten thousand dollars.','B1'],
    ['apply','申请；适用','Apply the same rule to all orders.','B1'],
    ['approach','方法','This approach saves two days.','B2'],
    ['approve','批准','The manager approved the change.','B1'],
    ['arrange','安排','I arranged a meeting for Monday.','B1'],
    ['assess','评估','We assess the risk every week.','B2'],
    ['assign','指派','Assign one engineer to the line.','B1'],
    ['assist','协助','Please assist the new planner.','B1'],
    ['assume','假设','Do not assume the price is fixed.','B2'],
    ['attach','附上','I attached the drawing to the email.','B1'],
    ['avoid','避免','We avoid overtime at month end.','B1'],
    ['balance','平衡','We balance cost and speed.','B2'],
    ['benefit','好处；受益','The new layout brings a cost benefit.','B1'],
    ['calculate','计算','Calculate the total lead time.','B1'],
    ['cancel','取消','The customer cancelled the order.','A2'],
    ['challenge','挑战','Late material is our biggest challenge.','B1'],
    ['check','核对','Check the quantity before shipping.','A2'],
    ['claim','索赔；主张','The customer claimed for the damage.','B2'],
    ['collect','收集','Collect the data from the line.','B1'],
    ['combine','合并','Combine the two orders into one shipment.','B1'],
    ['communicate','沟通','Communicate the change to all shifts.','B1'],
    ['compare','比较','Compare this quote with last year.','B1'],
    ['complete','完成','Complete the report by Friday.','B1'],
    ['concern','担忧；涉及','Quality is my main concern.','B1'],
    ['condition','状况；条件','The goods arrived in good condition.','B1'],
    ['consider','考虑','We are considering a second supplier.','B1'],
    ['contain','包含','The box contains twelve pieces.','B1'],
    ['control','控制','Control the WIP level on the line.','B1'],
    ['correct','正确的；改正','Please correct the address on the invoice.','B1'],
    ['cost','成本','Freight cost went up by eight percent.','B1'],
    ['cover','覆盖；涵盖','Safety stock covers three days.','B1'],
    ['create','创建','Create a purchase order today.','B1'],
    ['decide','决定','We decided to split the shipment.','A2'],
    ['decrease','减少','Defects decreased last month.','B1'],
    ['define','定义','Define the scope before the kick-off.','B2'],
    ['delay','延误','The delay came from customs clearance.','B1'],
    ['demand','需求','Demand is higher than the forecast.','B1'],
    ['describe','描述','Describe the issue in one sentence.','B1'],
    ['develop','开发','We develop two new models a year.','B1'],
    ['differ','不同','The two quotes differ in freight.','B2'],
    ['discuss','讨论','Let us discuss the price tomorrow.','B1'],
    ['document','记录；文件','Document every change in the system.','B2'],
    ['double','翻倍','Volume doubled in the second half.','B1'],
    ['effect','影响','The change has a small effect on cost.','B1'],
    ['ensure','确保','Ensure the label matches the drawing.','B2'],
    ['establish','建立','We established a new supplier base.','B2'],
    ['estimate','估计','Estimate the freight before quoting.','B1'],
    ['examine','检查','Examine the sample before approval.','B2'],
    ['exist','存在','A gap exists between plan and capacity.','B1'],
    ['expand','扩展','We plan to expand the warehouse.','B1'],
    ['experience','经验','She has five years of PMC experience.','B1'],
    ['explain','解释','Explain the delay to the customer.','B1'],
    ['express','表达','Express the risk clearly in the email.','B1'],
    ['factor','因素','Freight is a key factor in the price.','B2'],
    ['fail','失败','The test failed on the second unit.','B1'],
    ['figure','数字','Check the figures in the report.','B1'],
    ['fill','填满；满足','We can fill the order next week.','B1'],
    ['final','最终的','The final price is twelve dollars.','B1'],
    ['fix','修复；确定','Fix the date before we book the vessel.','B1'],
    ['focus','聚焦','Focus on the top three risks.','B1'],
    ['follow','遵循；跟进','Follow the standard process.','B1'],
    ['gain','获得','We gained two days by cross-docking.','B2'],
    ['generate','产生','The line generates nine hundred units a day.','B2'],
    ['guarantee','保证','We cannot guarantee the date yet.','B2'],
    ['handle','处理','I will handle the complaint.','B1'],
    ['identify','识别','Identify the root cause first.','B1'],
    ['improve','改善','We improved the picking speed.','B1'],
    ['include','包括','The quote includes packing.','B1'],
    ['increase','增加','Volume increased by ten percent.','B1'],
    ['inform','通知','Inform the customer about the new date.','B1'],
    ['issue','问题；签发','We found an issue in the label.','B1'],
    ['lack','缺乏','We lack one connector for the build.','B1'],
    ['launch','上市；启动','The launch is planned for March.','B1'],
    ['limit','限制','There is a limit of two changes a week.','B1'],
    ['maintain','维持','Maintain the stock at two weeks.','B2'],
    ['manage','管理','She manages three planners.','B1'],
    ['measure','衡量','We measure on-time delivery monthly.','B1'],
    ['meet','满足；会面','Can we meet the customer deadline?','B1'],
    ['mention','提到','He mentioned a new requirement.','B1'],
    ['method','方法','This method reduces handling.','B2'],
    ['negotiate','谈判','We negotiated a two percent discount.','B1'],
    ['notice','注意；通知','I noticed a wrong part number.','B1'],
    ['obtain','获得','Obtain approval before shipping.','B2'],
    ['offer','提供','The supplier offered a better price.','B1'],
    ['operate','运营','We operate two shifts.','B1'],
    ['opportunity','机会','There is an opportunity to save freight.','B1'],
    ['organize','组织','Organize the files by project.','B1'],
    ['perform','表现；执行','The supplier performed well last quarter.','B1'],
    ['plan','计划','Plan the material one month ahead.','A2'],
    ['prepare','准备','Prepare the shipping documents.','B1'],
    ['prevent','防止','Clear labels prevent wrong shipment.','B1'],
    ['process','流程','The process takes three days.','B1'],
    ['produce','生产','The plant produces thirty thousand units a month.','B1'],
    ['provide','提供','Please provide the packing list.','B1'],
    ['purchase','采购','We purchase the motor locally.','B1'],
    ['reach','达到','Stock reached the safety level.','B1'],
    ['receive','收到','We received the goods yesterday.','A2'],
    ['reduce','减少','Reduce the order quantity to five hundred.','B1'],
    ['remain','仍然是','Two issues remain open.','B1'],
    ['replace','替换','Replace the old fixture this week.','B1'],
    ['require','需要','The customer requires a weekly report.','B1'],
    ['respond','回应','Please respond before noon.','B1'],
    ['result','结果','The result is better than expected.','B1'],
    ['review','评审','We review the forecast every Monday.','B1'],
    ['select','选择','Select two suppliers for the RFQ.','B1'],
    ['solve','解决','We solved the shortage in two days.','B1'],
    ['source','采购；来源','We source the cable from two countries.','B2'],
    ['specific','具体的','Give me a specific date.','B1'],
    ['standard','标准','The standard packing is twenty-four cartons.','B1'],
    ['succeed','成功','The trial order succeeded.','B1'],
    ['suggest','建议','I suggest a small buffer stock.','B1'],
    ['support','支持','Engineering supports the change.','B1'],
    ['track','跟踪','Track the shipment daily.','B1'],
    ['transfer','转移','Transfer the stock to the other warehouse.','B1'],
    ['understand','理解','I understand the customer concern.','A2'],
    ['update','更新','Update the tracker every morning.','B1'],
    ['verify','核实','Verify the quantity on the dock.','B2'],
    ['volume','数量；产能','Volume is stable this quarter.','B2']
  ];
  /* 短语：职场高频搭配，自撰 */
  const PHRASES2=[
    ['bring forward the delivery date','把交期提前','The customer wants to bring forward the delivery date by three days.'],
    ['move up the meeting','把会议提前','Can we move up the meeting to ten o clock?'],
    ['touch base with sb.','与某人简单沟通','I will touch base with the planner this afternoon.'],
    ['loop sb. in','把某人加入沟通','Please loop in the quality team on this issue.'],
    ['take the lead','牵头负责','She will take the lead on the new model.'],
    ['raise a purchase order','下采购订单','We raised a purchase order for two thousand units.'],
    ['place an order','下单','The customer placed an order last Friday.'],
    ['clear the backlog','清理积压','The team stayed late to clear the backlog.'],
    ['hold the shipment','暂缓出货','We have to hold the shipment until the label is fixed.'],
    ['release the order to production','把订单下到生产','We release the order to production on Monday.'],
    ['run a trial','试做；试跑','We will run a trial next week.'],
    ['check the stock level','查库存水平','Please check the stock level before the meeting.'],
    ['book the vessel','订舱','We need to book the vessel by Wednesday.'],
    ['clear customs','清关','The goods cleared customs this morning.'],
    ['split the shipment','分批出货','We split the shipment into two lots.'],
    ['absorb the cost','承担成本','The supplier agreed to absorb the freight cost.'],
    ['meet the target','达成目标','We met the target two days early.'],
    ['miss the deadline','错过截止时间','We cannot miss the deadline again.'],
    ['in the pipeline','在推进中','Two changes are in the pipeline.'],
    ['on hold','暂停','The project is on hold until the budget is approved.'],
    ['under review','正在评审','The quotation is still under review.'],
    ['as scheduled','按计划','The pilot run started as scheduled.'],
    ['at the latest','最晚','Please reply by Friday at the latest.'],
    ['going forward','今后','Going forward we will check the BOM weekly.']
  ];
  /* 术语：中英对照参照 CSCMP 供应链管理词汇表与 GB/T 18354《物流术语》 */
  const TERMS2=[
    ['supply chain management (SCM)','供应链管理','SCM plans and manages sourcing, conversion and logistics.'],
    ['demand planning','需求计划','Demand planning starts from the sales forecast.'],
    ['supply planning','供应计划','Supply planning checks capacity and material.'],
    ['sales and operations planning (S&OP)','销售与运营计划','S&OP aligns sales, production and finance every month.'],
    ['master production schedule (MPS)','主生产计划','The MPS shows what we build and when.'],
    ['material requirements planning (MRP)','物料需求计划','MRP converts the MPS into material needs.'],
    ['capacity planning','产能计划','Capacity planning shows the gap between load and output.'],
    ['available to promise (ATP)','可承诺量','ATP tells sales what we can promise.'],
    ['order cycle time','订单周期','Order cycle time is from receipt to delivery.'],
    ['perfect order','完美订单','A perfect order arrives on time, complete and undamaged.'],
    ['fill rate','订单满足率','The fill rate was ninety-six percent last month.'],
    ['stock keeping unit (SKU)','库存单位','We have eight hundred SKUs in the warehouse.'],
    ['ABC classification','ABC 分类','ABC classification sorts items by value.'],
    ['economic order quantity (EOQ)','经济订货批量','EOQ balances ordering cost and holding cost.'],
    ['reorder point','再订货点','The reorder point is set at two weeks of demand.'],
    ['days of inventory','库存天数','Days of inventory went down to thirty.'],
    ['inventory accuracy','库存准确率','Inventory accuracy is checked every month.'],
    ['cycle counting','循环盘点','Cycle counting checks a few SKUs every day.'],
    ['kitting','齐套；配套','Kitting collects all parts before the build.'],
    ['line-side feeding','线边供料','Line-side feeding keeps two hours of stock at the line.'],
    ['kanban','看板','Kanban signals when to replenish the line.'],
    ['milk run','循环取货','The milk run collects parts from three suppliers a day.'],
    ['consignment stock','寄售库存','Consignment stock belongs to the supplier until used.'],
    ['supplier scorecard','供应商评分卡','The supplier scorecard covers quality, delivery and cost.'],
    ['total cost of ownership (TCO)','总拥有成本','TCO includes price, freight and quality cost.'],
    ['landed cost','到岸成本','Landed cost adds freight, duty and insurance.'],
    ['incoterms','国际贸易术语','Incoterms define who pays freight and risk.'],
    ['freight forwarder','货运代理','The freight forwarder booked the space for us.'],
    ['customs broker','报关行','The customs broker handled the declaration.'],
    ['last mile delivery','最后一公里配送','Last mile delivery is the most expensive part.'],
    ['fulfillment center','履约中心','The fulfillment center ships online orders.'],
    ['bullwhip effect','牛鞭效应','The bullwhip effect makes demand swings bigger upstream.'],
    ['expediting','催料；加急','Expediting cost us extra freight last month.'],
    ['obsolescence','呆滞；报废','Obsolescence risk grows with long lead times.'],
    ['safety lead time','安全提前期','We add two days of safety lead time.']
  ];
  /* 文章：A2–B1，逐句中英对照。前 3 篇改写自 Simple English Wikipedia（CC BY-SA 3.0），其余原创 */
  const ESSAYS2=[
    {title:'What Is a Supply Chain?｜什么是供应链',scene:'供应链基础',level:'A2-B1',
     source:'改写自 Simple English Wikipedia "Supply chain"（CC BY-SA 3.0）',
     url:'https://simple.wikipedia.org/wiki/Supply_chain',
     sentences:[
      ['A supply chain moves a product or a service from the supplier to the customer.','供应链把产品或服务从供应商送到客户手里。'],
      ['It includes the people, the activities, the information and the resources.','它包含人员、活动、信息和资源。'],
      ['The chain turns raw materials and parts into a finished product.','这条链把原材料和零件变成成品。'],
      ['The finished product is then delivered to the end user.','成品随后被送到最终用户手中。'],
      ['The term is most used in business and in finance.','这个词最常用于商业和金融领域。'],
      ['Supply chain management became important in the early nineteen nineties.','供应链管理在一九九零年代初变得重要起来。']
     ]},
    {title:'What Is Logistics?｜什么是物流',scene:'物流基础',level:'A2-B1',
     source:'改写自 Simple English Wikipedia "Logistics"（CC BY-SA 3.0）',
     url:'https://simple.wikipedia.org/wiki/Logistics',
     sentences:[
      ['Logistics means managing the movement of goods or information.','物流指的是管理货物或信息的流动。'],
      ['It involves transport, inventory, packaging and supplies.','它涉及运输、库存、包装和物料。'],
      ['There are business logistics, production logistics and military logistics.','有商业物流、生产物流和军事物流。'],
      ['A logistics company moves and stores goods for its customers.','物流公司为客户搬运和存放货物。'],
      ['It helps goods travel from the manufacturer to the consumer.','它帮助货物从制造商流向消费者。']
     ]},
    {title:'What Is Inventory?｜什么是库存',scene:'库存基础',level:'A2-B1',
     source:'改写自 Simple English Wikipedia "Inventory"（CC BY-SA 3.0）',
     url:'https://simple.wikipedia.org/wiki/Inventory',
     sentences:[
      ['Inventory means the goods that a company stores and manages.','库存指公司存放和管理的货物。'],
      ['It can include raw materials, parts, finished goods and retail products.','它可以包括原材料、零件、成品和零售商品。'],
      ['Inventory is kept in warehouses and distribution centers.','库存放在仓库和配送中心。'],
      ['Too much inventory ties up cash.','库存太多会占用资金。'],
      ['Too little inventory stops the line.','库存太少会让产线停下来。']
     ]},
    {title:'A Weekly S and OP Meeting｜周度 S&OP 会议',scene:'计划会议',level:'A2-B1',
     source:'原创 A2–B1（参照 CSCMP 术语表编写）',url:'',
     sentences:[
      ['Every Monday we hold a short S and OP meeting.','每周一我们开一个简短的 S&OP 会议。'],
      ['Sales shares the latest demand and the main changes.','销售分享最新需求和主要变化。'],
      ['Planning shows the capacity and the material gaps.','计划展示产能和物料缺口。'],
      ['We agree on one number for the next four weeks.','我们对未来四周确定一个数字。'],
      ['After the meeting I update the action list and send it out.','会后我更新行动项清单并发出。']
     ]},
    {title:'When the Vessel Is Late｜船期延误',scene:'交期风险',level:'A2-B1',
     source:'原创 A2–B1',url:'',
     sentences:[
      ['The forwarder told me the vessel would leave on Tuesday.','货代告诉我船周二开。'],
      ['On Wednesday it was still at the port because of congestion.','周三它还堵在港口。'],
      ['The delay means one week of extra transit time.','这意味着多出一周的运输时间。'],
      ['I checked the safety stock and it covers only four days.','我查了安全库存，只够四天。'],
      ['I informed the customer and asked for a new delivery plan.','我通知了客户，并申请新的交付方案。'],
      ['We air freighted two cartons to protect the pilot run.','我们空运了两箱货，保住试产。']
     ]},
    {title:'Cycle Counting in the Warehouse｜仓库循环盘点',scene:'库存准确',level:'A2-B1',
     source:'原创 A2–B1（参照 CSCMP 术语表编写）',url:'',
     sentences:[
      ['We count a small group of SKUs every working day.','每个工作日我们盘一小批 SKU。'],
      ['The system picks the items with the highest value first.','系统优先挑价值最高的物料。'],
      ['If the count does not match, we check the last movements.','如果数量不符，我们查最近的出入库记录。'],
      ['Most differences come from wrong picking or wrong labels.','多数差异来自拣错货或标签错误。'],
      ['We fix the root cause and count the same item again next week.','我们修正根因，下周再盘同一物料。']
     ]},
    {title:'Reviewing a Supplier Scorecard｜供应商评分复盘',scene:'供应商管理',level:'A2-B1',
     source:'原创 A2–B1（参照 CSCMP 术语表编写）',url:'',
     sentences:[
      ['We review the supplier scorecard every quarter.','我们每季度复盘供应商评分卡。'],
      ['The score covers quality, delivery, cost and response.','评分涵盖质量、交付、成本和响应。'],
      ['This supplier scored well on quality but missed two deliveries.','这家供应商质量得分不错，但漏交两次。'],
      ['We asked for a recovery plan with clear dates.','我们要求给出带明确日期的改善计划。'],
      ['If delivery does not improve, we will move part of the volume.','如果交付没有改善，我们会转移部分份额。']
     ]},
    {title:'Explaining a Delay to the Customer｜向客户解释延误',scene:'客户沟通',level:'A2-B1',
     source:'原创 A2–B1',url:'',
     sentences:[
      ['The customer asked why the shipment was two days late.','客户问为什么出货晚了两天。'],
      ['The cause was a missing connector from our supplier.','原因是供应商少了一个连接器。'],
      ['I explained the cause, the impact and the recovery plan.','我说明了原因、影响和补救方案。'],
      ['We promised to ship eighty percent tomorrow and the rest on Friday.','我们承诺明天出八成，剩下周五出。'],
      ['I sent a short summary by email so nothing was missed.','我用邮件发了简短总结，避免遗漏。']
     ]}
  ];
  /* 免费资源来源与许可（可点击） */
  const SRC2=[
    {name:'NGSL / BSL 词表',note:'New General Service List 及其商务词表 BSL，CC BY-SA 4.0，允许商用',url:'https://www.newgeneralservicelist.com/new-general-service-list'},
    {name:'CSCMP 供应链管理词汇表',note:'Council of Supply Chain Management Professionals 公开词汇表',url:'https://cscmp.org'},
    {name:'MIT × CSCMP 供应链词汇表',note:'MIT CTL 与 CSCMP 供应链可持续性词汇表，网页免费查阅',url:'https://sscs.mit.edu/glossary/'},
    {name:'GB/T 18354《物流术语》',note:'国家标准，公开可查，用于中英对照校对',url:'https://openstd.samr.gov.cn'},
    {name:'VOA Learning English',note:'美国之音慢速英语，文本属公有领域，可转载（注明 learningenglish.voanews.com）',url:'https://learningenglish.voanews.com'},
    {name:'Simple English Wikipedia',note:'CC BY-SA 3.0，本库 3 篇文章为改写版并标注出处',url:'https://simple.wikipedia.org'}
  ];
  const SRC=[
    '术语中英对照：CSCMP 供应链管理词汇表 + GB/T 18354《物流术语》（公开可查）',
    '单词选词：NGSL 1.2 / BSL 高频商务词表（CC BY-SA 4.0，可商用）',
    '场景短文：3 篇改写自 Simple English Wikipedia（CC BY-SA 3.0），其余按 A2–B1 原创'
  ];

  /* ==================== 二、幂等入库 ==================== */
  function seedEng(force){
    const d=db();
    if(d.engSeedV>=2&&!force)return 0;
    d.vocab=d.vocab||[];d.essays=d.essays||[];
    const seen=new Set(d.vocab.map(x=>String(x.word||'').trim().toLowerCase()));
    let n=0;
    const push=(word,meaning,category,example,dayOff,level)=>{
      const k=String(word).trim().toLowerCase();
      if(seen.has(k))return;
      seen.add(k);
      d.vocab.push({id:uid('V'),word,meaning,category,example,
        tags:['免费素材'].concat(level?[level]:[]),
        state:'新词',next:addDays(dayOff),source:'免费素材库',level:level||''});
      n++;
    };
    WORDS.forEach((w,i)=>push(w[0],w[1],'职场高频词',w[2],i%7));
    PHRASES.forEach((w,i)=>push(w[0],w[1],'短语',w[2],(i%7)));
    TERMS.forEach((w,i)=>push(w[0],w[1],'供应链术语',w[2],(i%7)));
    WORDS2.forEach((w,i)=>push(w[0],w[1],'职场高频词',w[2],(i%7),w[3]));
    PHRASES2.forEach((w,i)=>push(w[0],w[1],'短语',w[2],(i%7)));
    TERMS2.forEach((w,i)=>push(w[0],w[1],'供应链术语',w[2],(i%7)));
    ESSAYS.concat(ESSAYS2).forEach(e=>{
      const en=e.sentences.map(s=>s[0]).join(' ');
      if(d.essays.some(x=>x.title===e.title))return;
      d.essays.push({id:uid('ES'),title:e.title,scene:e.scene,level:e.level,
        text:en+'\n\n'+e.sentences.map(s=>s[1]).join(''),
        en,zh:e.sentences.map(s=>s[1]).join(''),
        sentences:e.sentences.map(s=>({en:s[0],zh:s[1]})),
        words:'',date:T(),source:e.source||'原创 A2-B1（免费素材库）',url:e.url||''});
      n++;
    });
    d.engSeedV=2;
    if(n){save({quiet:true})}
    return n;
  }

  /* ==================== 三、打字默写 ==================== */
  const POOL={
    phrase:()=>db().vocab.filter(x=>x.category==='短语'),
    term:()=>db().vocab.filter(x=>x.category==='供应链术语'),
    word:()=>db().vocab.filter(x=>x.category==='职场高频词'),
    sentence:(essayTitle)=>{
      const out=[];
      db().essays.filter(e=>!essayTitle||e.title===essayTitle)
        .forEach(e=>(e.sentences||[]).forEach(s=>out.push({word:s.en,meaning:s.zh,category:'文章句子',essay:e.title})));
      return out;
    }
  };
  const MODE_LABEL={phrase:'短语默写',term:'术语默写',word:'单词默写',sentence:'文章句子默写',essay:'整篇逐句听写'};
  const MODE_NAME={phrase:'短语',term:'供应链术语',word:'职场单词',sentence:'文章句子',essay:'整篇文章'};
  const norm=s=>String(s||'').toLowerCase().replace(/[’‘]/g,"'")
    .replace(/[.,!?;:"“”‘’()（）\[\]\-–—/]/g,' ').replace(/\s+/g,' ').trim();
  function levenshtein(a,b){
    const m=a.length,n=b.length;if(!m)return n;if(!n)return m;
    let prev=Array.from({length:n+1},(_,i)=>i),cur=new Array(n+1);
    for(let i=1;i<=m;i++){cur[0]=i;
      for(let j=1;j<=n;j++){cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1))}
      [prev,cur]=[cur,prev]}
    return prev[n];
  }
  const normTok=s=>norm(s).split(' ').filter(Boolean);
  /* 逐词对照：返回带标记的 HTML */
  function diffHTML(user,answer){
    const u=normTok(user),a=normTok(answer);
    const out=a.map(w=>`<span class="dd-word">${esc(w)}</span>`);
    const missing=a.filter(w=>!u.includes(w));
    return {ok:norm(user)===norm(answer),
      answerHTML:out.join(' '),
      missing:missing.length};
  }
  let SESS=null;
  let DRAFT={mode:'phrase',quiz:'listen',size:10,scope:'0',essay:''};

  /* ---------- 语音朗读（浏览器内置 TTS，免费、无需联网；口音/性别跟着全站设置走） ---------- */
  function speak(text,rate,done){
    const V=window.PMC_VOICE;
    if(V)return V.speak(text,{rate:rate||undefined,onend:done});
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){toast('当前浏览器不支持朗读，请用 Chrome 或 Edge');return false}
    try{
      const u=new SpeechSynthesisUtterance(String(text||''));
      u.lang='en-US';u.rate=rate||0.92;
      if(done)u.onend=done;
      window.speechSynthesis.speak(u);
      return true;
    }catch(e){console.warn('[v22-eng] tts',e);return false}
  }
  function speakAll(texts,rate){
    if(!window.speechSynthesis)return;
    window.speechSynthesis.cancel();
    const list=(texts||[]).slice();
    const next=()=>{const t=list.shift();if(!t)return;speak(t,rate,next)};
    next();
  }
  if(window.speechSynthesis){try{window.speechSynthesis.getVoices()}catch(e){}}
  /* 首次打开时系统语音列表可能还没加载完，加载好后刷新一次让“当前音色/可用语音数”显示准确 */
  if(window.speechSynthesis&&window.speechSynthesis.addEventListener){
    try{
      window.speechSynthesis.addEventListener('voiceschanged',()=>{
        if(!SESS&&document.querySelector('#v22-voice-accent'))N().navigate('v22-dictation');
      },{once:true});
    }catch(e){}
  }

  /* ---------- 提示：逐级给线索，不直接给答案 ---------- */
  function maskText(text,level){
    return String(text||'').split(/\s+/).filter(Boolean).map((w,i)=>{
      if(level>=3&&i===0)return `<b style="color:#0f766e">${esc(w)}</b>`;
      const clean=w.replace(/[^A-Za-z'’\-]/g,'');
      const n=Math.max(1,clean.length);
      return `<span style="color:#1e40af">${esc(clean.slice(0,1))}${'_'.repeat(Math.max(0,n-1))}</span>`;
    }).join(' ');
  }

  function buildSession(mode,size,onlyDue,opt){
    const o=opt||{};
    const quiz=mode==='essay'?'listen':(o.quiz==='trans'?'trans':'listen');
    let pool;
    if(mode==='essay'){
      const e=db().essays.find(x=>x.title===o.essay)||db().essays[0];
      if(!e)return null;
      const items=(e.sentences||[]).map(s=>({id:'',prompt:s.zh,answer:s.en,essay:e.title,cat:'文章句子'}));
      return {mode,quiz,essay:e.title,items,i:0,right:0,wrong:[],checked:false,last:null,hint:0,plays:0,hints:0,draft:'',startedAt:new Date().toISOString()};
    }
    pool=(POOL[mode]?POOL[mode]():[]).slice();
    if(onlyDue){const t=today();const due=pool.filter(x=>!x.next||x.next<=t);if(due.length)pool=due}
    if(!pool.length)return null;
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
    const items=pool.slice(0,Math.max(1,Math.min(size||10,pool.length))).map(x=>({
      id:x.id||'',prompt:x.meaning||'',answer:x.word||'',essay:x.essay||'',cat:x.category||''}));
    return {mode,quiz,essay:'',items,i:0,right:0,wrong:[],checked:false,last:null,hint:0,plays:0,hints:0,draft:'',startedAt:new Date().toISOString()};
  }

  function saveLog(){
    const d=db();d.dictationLog=d.dictationLog||[];
    const total=SESS.items.length,right=SESS.right;
    d.dictationLog.unshift({id:uid('DT'),date:today(),at:new Date().toISOString(),mode:SESS.mode,quiz:SESS.quiz||'trans',
      essay:SESS.essay||'',total,right,hints:SESS.hints||0,plays:SESS.plays||0,
      wrong:SESS.wrong.map(w=>({en:w.answer,zh:w.prompt})),
      acc:total?Math.round(right/total*100):0});
    d.dictationLog=d.dictationLog.slice(0,60);
    save();
  }
  /* 错题打标：命中词库则累计错误次数并标记"错词"，进错词本 */
  function markWrong(it){
    const v=db().vocab.find(x=>String(x.word||'').toLowerCase()===String(it.answer||'').toLowerCase());
    if(v){v.state='错词';v.wrongCount=(v.wrongCount||0)+1;v.lastWrong=today()}
  }

  function setupCard(){
    const counts={phrase:POOL.phrase().length,term:POOL.term().length,word:POOL.word().length,sentence:POOL.sentence().length};
    const logs=(db().dictationLog||[]).slice(0,6);
    const d=DRAFT;
    const essayOpts=db().essays.map(e=>`<option value="${esc(e.title)}" ${d.essay===e.title?'selected':''}>${esc(e.title)}（${(e.sentences||[]).length} 句）</option>`).join('');
    return `<div class="card">
      <h3 class="sectiontitle">${I.edit||''} 开始一局</h3>
      <div class="formgrid">
        <div class="field"><label>练什么</label>
          <select id="v22-dict-mode" onchange="window.V22ACTION('v22-dict-sync')">
            <option value="phrase" ${d.mode==='phrase'?'selected':''}>短语（${counts.phrase} 条）</option>
            <option value="term" ${d.mode==='term'?'selected':''}>供应链术语（${counts.term} 条）</option>
            <option value="word" ${d.mode==='word'?'selected':''}>职场单词（${counts.word} 条）</option>
            <option value="sentence" ${d.mode==='sentence'?'selected':''}>文章句子（${counts.sentence} 句）</option>
            <option value="essay" ${d.mode==='essay'?'selected':''}>整篇文章 · 逐句</option>
          </select></div>
        <div class="field"><label>怎么练</label>
          <select id="v22-dict-quiz" onchange="window.V22ACTION('v22-dict-sync')" ${d.mode==='essay'?'disabled':''}>
            <option value="listen" ${d.quiz==='listen'?'selected':''}>🔊 只放音 → 听写（推荐）</option>
            <option value="trans" ${d.quiz==='trans'?'selected':''}>👀 看中文 → 打英文</option>
          </select></div>
        <div class="field" ${d.mode==='essay'?'':'style="display:none"'}><label>选文章</label>
          <select id="v22-dict-essay" onchange="window.V22ACTION('v22-dict-sync')">${essayOpts}</select></div>
        <div class="field"><label>题量</label>
          <select id="v22-dict-size"><option value="5" ${d.size==5?'selected':''}>5 题</option><option value="10" ${d.size==10?'selected':''}>10 题</option><option value="20" ${d.size==20?'selected':''}>20 题</option></select></div>
        <div class="field"><label>范围</label>
          <select id="v22-dict-scope"><option value="0" ${d.scope==='0'?'selected':''}>全部素材</option><option value="1" ${d.scope==='1'?'selected':''}>只练到期的</option></select></div>
      </div>
      <div class="toolbar"><button class="primary" data-action="v22-dict-build">开始</button>
      <button data-action="v22-dict-seed">${I.repeat||''} 重新导入免费素材</button></div>
      <p class="muted"><b>听写怎么用：</b>每题先点「▶ 播放」听 1–3 遍（可慢速、可连听三遍），听熟后再把听到的英文打出来；实在想不起来点「💡 提示」，会依次给中文意思 → 首字母骨架 → 第一个词，三级提示用完还不会可以点「看答案」。</p>
      <p class="muted">判分规则：忽略大小写与标点、多余空格；答案需与原文一致。答错会累计错误次数并自动进入错词本。</p>
    </div>
    <div class="card"><h3 class="sectiontitle">${I.volume||''} 朗读音色</h3>
      <div class="formgrid">
        <div class="field"><label>口音</label>
          <select id="v22-voice-accent">
            <option value="en-US" ${(window.PMC_VOICE?PMC_VOICE.get().accent:'en-US')==='en-US'?'selected':''}>美音（en-US）</option>
            <option value="en-GB" ${(window.PMC_VOICE?PMC_VOICE.get().accent:'en-US')==='en-GB'?'selected':''}>英音（en-GB）</option>
          </select></div>
        <div class="field"><label>声音</label>
          <select id="v22-voice-gender">
            <option value="female" ${(window.PMC_VOICE?PMC_VOICE.get().gender:'female')==='female'?'selected':''}>女声</option>
            <option value="male" ${(window.PMC_VOICE?PMC_VOICE.get().gender:'female')==='male'?'selected':''}>男声</option>
          </select></div>
        <div class="field"><label>语速</label>
          <select id="v22-voice-rate">
            <option value="0.7" ${(window.PMC_VOICE?PMC_VOICE.get().rate:1)==0.7?'selected':''}>0.7 很慢</option>
            <option value="0.85" ${(window.PMC_VOICE?PMC_VOICE.get().rate:1)==0.85?'selected':''}>0.85 慢</option>
            <option value="1" ${(window.PMC_VOICE?PMC_VOICE.get().rate:1)==1?'selected':''}>1.0 正常</option>
            <option value="1.15" ${(window.PMC_VOICE?PMC_VOICE.get().rate:1)==1.15?'selected':''}>1.15 稍快</option>
          </select></div>
      </div>
      <div class="toolbar"><button class="primary" data-action="v22-voice-apply">保存并试听</button></div>
      <p class="muted">当前：${esc(window.PMC_VOICE?PMC_VOICE.label():'系统默认')} · 本机可用英语语音 ${window.PMC_VOICE?PMC_VOICE.english().length:0} 个（想换具体音色可点系统/浏览器语音设置；此处按「口音 + 性别」自动挑最合适的一个）</p>
    </div>
    <div class="card"><h3 class="sectiontitle">${I.books||''} 素材来源（免费 · 可商用）</h3>
      ${SRC2.map(s=>`<div class="rowitem"><b>${esc(s.name)}</b><span class="muted">${esc(s.note)}</span>${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener">打开 ↗</a>`:''}</div>`).join('')}
      <p class="muted">已入库：单词 ${counts.word} · 短语 ${counts.phrase} · 术语 ${counts.term} · 短文 ${db().essays.length} 篇（${counts.sentence} 句可默写）。词表与术语来自上述公开授权资源，中文释义、例句与原创短文为本库自撰。</p>
    </div>
    <div class="card"><h3 class="sectiontitle">最近记录</h3>
      ${logs.map(l=>`<div class="rowitem"><b>${esc((MODE_NAME[l.mode]||'')+(l.quiz==='listen'?' · 听写':''))}</b>
        <span class="muted">${esc(l.date)} · ${l.right}/${l.total} 正确${l.hints?` · 用提示 ${l.hints} 次`:''}${l.plays?` · 听 ${l.plays} 遍`:''}</span>
        <span>${badge(l.acc+'%',l.acc>=80?'':'warn')}</span></div>`).join('')||empty('还没有记录','做一次测评或打卡后，这里会出现正确率趋势。')}
    </div>`;
  }

  function runCard(){
    const s=SESS,it=s.items[s.i],done=s.i>=s.items.length;
    if(done)return resultCard();
    const fb=s.last,listen=s.quiz==='listen';
    const label=(MODE_NAME[s.mode]||'')+(listen?' · 听写':' · 默写');
    const draft=s.draft||(fb?fb.input:'');
    const hint=s.hint||0;
    let hintBox='';
    if(hint>=1){
      const words=normTok(it.answer);
      const head=hint===1
        ? `${I.bulb||''} 线索 1：中文意思 — <b>${esc(it.prompt||'（无）')}</b>　共 ${words.length} 个词`
        : hint===2
          ? `${I.bulb||''} 线索 2：首字母骨架 —<div style="margin-top:6px;font-family:ui-monospace,Consolas,monospace;letter-spacing:1px">${maskText(it.answer,2)}</div>`
          : `${I.bulb||''} 线索 3：第一个词已给出 —<div style="margin-top:6px;font-family:ui-monospace,Consolas,monospace;letter-spacing:1px">${maskText(it.answer,3)}</div>`;
      hintBox=`<div style="margin:10px 0 0;padding:10px 12px;border-left:3px solid #3b82f6;background:#eff6ff;border-radius:6px;font-size:14px">${head}</div>`;
    }
    return `<div class="card">
      <div class="recordtop"><h3 class="sectiontitle">${esc(label)}</h3>
        <span>${badge('第 '+(s.i+1)+'/'+s.items.length+' 题')} ${badge('正确 '+s.right,'')} ${badge('错误 '+s.wrong.length,s.wrong.length?'warn':'')}</span></div>
      ${it.essay?`<p class="muted">出自：${esc(it.essay)}</p>`:''}
      <div class="card" style="background:var(--bg2,#f7f8fa)">
        <div class="label">${listen?'① 先听：点下面的按钮听英文（可反复听）':'请写出对应的英文'}</div>
        ${listen
          ? `<div class="toolbar" style="margin:6px 0 10px">
               <button class="primary" data-action="v22-dict-play">${I.play||''} 播放</button>
               <button data-action="v22-dict-play-slow">🐢 慢速</button>
               <button data-action="v22-dict-play3">${I.repeat||''} 连听 3 遍</button>
               ${s.mode==='essay'?'<button data-action="v22-dict-play-all">'+(I.book||'')+' 朗读整篇</button>':''}
             </div>
             <p class="muted" id="v22-dict-plays">已听 ${s.plays||0} 遍${s.plays?'':'（先听 1–2 遍再动笔）'}　<span style="opacity:.7">重复听不会清空你已打的字</span></p>`
          : `<div style="font-size:18px;font-weight:600;margin:6px 0 10px">${esc(it.prompt)}</div>`}
        ${listen?'<div class="label">② 再写：把听到的内容打出来</div>':''}
        <textarea id="v22-dict-input" rows="${s.mode==='sentence'||s.mode==='essay'?3:2}" placeholder="${listen?'听到什么打什么，拼不全也没关系，可以先写认识的词':'写出英文单词/短语'}"
          onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();window.V22ACTION('v22-dict-check')}">${esc(draft)}</textarea>
        ${hintBox}
      </div>
      ${fb?`<div class="card">
        <div class="recordtop"><b>${fb.ok?'✅ 完全正确':'❌ 有出入'}</b>
          <span>${fb.missing?badge('缺 '+fb.missing+' 处','warn'):''}${fb.ok?'':badge('拼写/词序核对','')}${fb.revealed?badge('看过答案','warn'):''}</span></div>
        <p><b>你的答案：</b>${esc(fb.input)||'<span class="muted">（空）</span>'}</p>
        <p><b>正确表述：</b>${fb.answerHTML}</p>
        <p class="muted">${I.volume||''} 对照听一遍正确读法：<button class="small" data-action="v22-dict-play-answer">播放答案</button></p>
        ${fb.ok?'':`<p class="muted">编辑距离 ${fb.dist} 个字符差异，按空格拆词后缺失 ${fb.missing} 个词。</p>`}
      </div>`:''}
      <div class="toolbar">
        ${fb?`<button class="primary" data-action="v22-dict-next">${s.i+1>=s.items.length?'看成绩':'下一题 →'}</button>`:
              `<button class="primary" data-action="v22-dict-check">检查（Enter）</button>`}
        ${!fb?`<button data-action="v22-dict-hint">${I.bulb||''} 提示${hint?`（已用 ${hint}/3）`:''}</button>`:''}
        ${!fb&&hint>=3?`<button data-action="v22-dict-reveal">看答案</button>`:''}
        ${!fb&&hint<3?`<button data-action="v22-dict-reveal-ask">不会，直接看答案</button>`:''}
        <button data-action="v22-dict-skip">跳过</button>
        <button data-action="v22-dict-quit">结束本局</button>
      </div>
    </div>`;
  }

  function resultCard(){
    const s=SESS,total=s.items.length,acc=total?Math.round((s.right/total)*100):0;
    const kpi=(label,num,cls,icon)=>`<div class="card kpi ${cls}"><div class="label">${icon} ${label}</div><div class="num">${num}</div></div>`;
    return `<div class="card">
      <h3 class="sectiontitle">本局成绩${s.quiz==='listen'?'（听写）':''}</h3>
      <div class="cards">${kpi('正确',s.right,'c-teal','✅')+kpi('错误',s.wrong.length,s.wrong.length?'c-orange':'','❌')+kpi('正确率',acc+'%',acc>=80?'c-teal':'c-orange','🎯')}</div>
      <p class="muted">共 ${total} 题 · 用提示 ${s.hints||0} 次 · 听音频 ${s.plays||0} 遍</p>
      ${s.wrong.length?`<h3 class="sectiontitle">错题清单（已标记易错）</h3>
        ${s.wrong.map(w=>`<div class="rowitem"><b>${esc(w.answer)}</b><span class="muted">${esc(w.prompt)}</span><button class="small" data-action="v22-dict-say" data-id="${esc(w.answer)}">${I.volume||''}</button></div>`).join('')}`:empty('全对，没有错题 👍','这一轮没有标记「不认识」的词，继续保持。')}
      <div class="toolbar">
        <button class="primary" data-action="v22-dict-redo">再练一遍错题</button>
        <button data-action="v22-dict-reset">回到开始页</button>
      </div>
    </div>`;
  }

  R('v22-dictation','英语学习中心','打字默写',()=>{
    const s=SESS;
    return `${head('打字默写 / 听写','先听音频听熟，再把英文打出来；短语、术语、单词、整篇文章都能练，卡住可逐级提示')}
      ${s?runCard():setupCard()}`;
  });

  /* ---------- 动作 ---------- */
  const on=(a,fn)=>S().on(a,fn);
  const refresh=()=>{N().navigate('v22-dictation');setTimeout(()=>{const el=$('#v22-dict-input');if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}},60)};

  on('v22-dict-seed',()=>{
    const n=seedEng(true);
    toast(n?`已导入 ${n} 条免费素材`:'素材都已在库里，没有新增');
    N().navigate('v22-dictation');
  });
  /* 切换练习内容/方式时把选择存进 DRAFT，避免重渲染丢选项 */
  on('v22-dict-sync',()=>{
    DRAFT.mode=$('#v22-dict-mode')?.value||DRAFT.mode;
    const q=$('#v22-dict-quiz');if(q&&!q.disabled)DRAFT.quiz=q.value;
    const es=$('#v22-dict-essay');if(es)DRAFT.essay=es.value;
    DRAFT.size=+($('#v22-dict-size')?.value||DRAFT.size);
    DRAFT.scope=$('#v22-dict-scope')?.value||DRAFT.scope;
    refreshKeep();
  });
  function refreshKeep(){
    const cur=$('#v22-dict-input');const keep=cur?cur.value:'';
    if(SESS)SESS.draft=keep;
    N().navigate('v22-dictation');
  }
  on('v22-dict-build',()=>{
    try{
    DRAFT.mode=$('#v22-dict-mode')?.value||'phrase';
    DRAFT.quiz=$('#v22-dict-quiz')?.value||'listen';
    DRAFT.size=+($('#v22-dict-size')?.value||10);
    DRAFT.scope=$('#v22-dict-scope')?.value||'0';
    DRAFT.essay=$('#v22-dict-essay')?.value||'';
    const s=buildSession(DRAFT.mode,DRAFT.size,DRAFT.scope==='1',{quiz:DRAFT.quiz,essay:DRAFT.essay});
    if(!s){toast('这个分类还没有素材，先点「重新导入免费素材」');return}
    SESS=s;refresh();
    if(s.quiz==='listen')setTimeout(()=>{if(!SESS)return;speak(SESS.items[0]?.answer||'');bumpPlays(1)},450);
    }catch(e){toast('开始失败：'+e.message);console.error(e)}
  });
  /* ---- 听 ---- */
  /* 重复听只更新计数，不重渲染页面，避免清空已经打出来的内容 */
  function bumpPlays(n){
    if(!SESS)return;
    SESS.plays=(SESS.plays||0)+n;
    const el=document.getElementById('v22-dict-plays');
    if(el)el.textContent=`已听 ${SESS.plays} 遍　（重复听不会清空你已打的字）`;
  }
  on('v22-dict-play',()=>{
    if(!SESS)return;const it=SESS.items[SESS.i];if(!it)return;
    bumpPlays(1);speak(it.answer,0.92);
  });
  on('v22-dict-play-slow',()=>{
    if(!SESS)return;const it=SESS.items[SESS.i];if(!it)return;
    bumpPlays(1);speak(it.answer,0.6);
  });
  on('v22-dict-play3',()=>{
    if(!SESS)return;const it=SESS.items[SESS.i];if(!it)return;
    bumpPlays(3);speakAll([it.answer,it.answer,it.answer],0.85);
  });
  on('v22-dict-play-all',()=>{
    if(!SESS||SESS.mode!=='essay')return;
    speakAll(SESS.items.map(x=>x.answer),0.85);
    toast('正在朗读整篇');
  });
  on('v22-dict-play-answer',()=>{
    if(!SESS)return;const it=SESS.items[SESS.i];if(it)speak(it.answer,0.85);
  });
  on('v22-dict-say',text=>speak(String(text||''),0.85));
  on('v22-voice-apply',()=>{
    if(!window.PMC_VOICE){toast('当前环境不支持语音设置');return}
    PMC_VOICE.set({
      accent:$('#v22-voice-accent')?.value||'en-US',
      gender:$('#v22-voice-gender')?.value||'female',
      rate:+($('#v22-voice-rate')?.value||1)
    });
    toast('已保存并按新音色朗读');
    speak('Schedule, supplier and shipment are the key words. Please confirm the delivery date.',undefined);
    refreshKeep();
  });
  /* ---- 提示 / 看答案 ---- */
  on('v22-dict-hint',()=>{
    if(!SESS)return;
    const cur=$('#v22-dict-input');if(cur)SESS.draft=cur.value;
    SESS.hint=Math.min(3,(SESS.hint||0)+1);
    SESS.hints=(SESS.hints||0)+1;
    refresh();
  });
  on('v22-dict-reveal-ask',()=>{
    if(!confirm('直接看答案会记为答错（并进入错词本），确定要看？'))return;
    if(!SESS)return;
    const cur=$('#v22-dict-input');if(cur)SESS.draft=cur.value;
    SESS.hint=3;
    revealNow();
  });
  on('v22-dict-reveal',()=>revealNow());
  function revealNow(){
    if(!SESS)return;
    const it=SESS.items[SESS.i];if(!it)return;
    const input=SESS.draft||'';
    const d=diffHTML(input,it.answer);
    SESS.last={input,ok:false,revealed:true,answerHTML:d.answerHTML,missing:d.missing,dist:levenshtein(norm(input),norm(it.answer))};
    SESS.checked=true;
    SESS.wrong.push(it);markWrong(it);
    speak(it.answer,0.85);
    S().persist();
    refresh();
  }
  on('v22-dict-check',()=>{
    if(!SESS)return;
    const it=SESS.items[SESS.i];if(!it)return;
    const input=$('#v22-dict-input')?.value||'';
    SESS.draft=input;
    const d=diffHTML(input,it.answer);
    const ok=d.ok&&norm(input).length>0;
    SESS.last={input,ok,answerHTML:d.answerHTML,missing:d.missing,dist:levenshtein(norm(input),norm(it.answer))};
    SESS.checked=true;
    if(ok)SESS.right++;
    else{SESS.wrong.push(it);markWrong(it)}
    if(!ok)save();else S().persist();
    refresh();
  });
  on('v22-dict-next',()=>{
    if(!SESS)return;
    SESS.i++;SESS.last=null;SESS.checked=false;SESS.hint=0;SESS.draft='';SESS.plays=0;
    if(SESS.i>=SESS.items.length){saveLog();SESS.i=SESS.items.length}
    refresh();
    if(SESS.i<SESS.items.length&&SESS.quiz==='listen'){setTimeout(()=>{if(!SESS||SESS.i>=SESS.items.length)return;speak(SESS.items[SESS.i].answer);bumpPlays(1)},320)}
  });
  on('v22-dict-skip',()=>{
    if(!SESS)return;
    const it=SESS.items[SESS.i];
    SESS.wrong.push(it);markWrong(it);save();
    SESS.i++;SESS.last=null;SESS.hint=0;SESS.draft='';
    if(SESS.i>=SESS.items.length)saveLog();
    refresh();
  });
  on('v22-dict-quit',()=>{
    if(!SESS)return;
    try{window.speechSynthesis&&window.speechSynthesis.cancel()}catch(e){}
    if(SESS.right||SESS.wrong.length)saveLog();
    SESS=null;toast('本局已结束');N().navigate('v22-dictation');
  });
  on('v22-dict-reset',()=>{
    try{window.speechSynthesis&&window.speechSynthesis.cancel()}catch(e){}
    SESS=null;N().navigate('v22-dictation');
  });
  on('v22-dict-redo',()=>{
    if(!SESS||!SESS.wrong.length)return;
    SESS={mode:SESS.mode,quiz:SESS.quiz,essay:SESS.essay||'',items:SESS.wrong.slice(),i:0,right:0,wrong:[],
      checked:false,last:null,hint:0,plays:0,hints:0,draft:'',startedAt:new Date().toISOString()};
    refresh();
  });

  /* ---------- 启动时幂等入库 ---------- */
  try{const n=seedEng(false);if(n)console.log('[v22-eng] 已导入免费素材',n,'条')}catch(e){console.warn('[v22-eng] seed failed',e)}
  window.PMC_ENG={seedEng,POOL,build:buildSession,
    dbg:()=>({sess:SESS?{mode:SESS.mode,i:SESS.i,n:SESS.items.length}:null,
      counts:{phrase:POOL.phrase().length,term:POOL.term().length,word:POOL.word().length,sentence:POOL.sentence().length}})};
})();


