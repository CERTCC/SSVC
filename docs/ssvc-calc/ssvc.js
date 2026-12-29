/*
 * Copyright (c) 2026 Carnegie Mellon University.
 * NO WARRANTY. THIS CARNEGIE MELLON UNIVERSITY AND SOFTWARE
 * ENGINEERING INSTITUTE MATERIAL IS FURNISHED ON AN "AS-IS" BASIS.
 * CARNEGIE MELLON UNIVERSITY MAKES NO WARRANTIES OF ANY KIND,
 * EITHER EXPRESSED OR IMPLIED, AS TO ANY MATTER INCLUDING, BUT
 * NOT LIMITED TO, WARRANTY OF FITNESS FOR PURPOSE OR
 * MERCHANTABILITY, EXCLUSIVITY, OR RESULTS OBTAINED FROM USE
 * OF THE MATERIAL. CARNEGIE MELLON UNIVERSITY DOES NOT MAKE
 * ANY WARRANTY OF ANY KIND WITH RESPECT TO FREEDOM FROM
 * PATENT, TRADEMARK, OR COPYRIGHT INFRINGEMENT.
 * Licensed under a MIT (SEI)-style license, please see LICENSE or contact
 * permission@sei.cmu.edu for full terms.
 * [DISTRIBUTION STATEMENT A] This material has been approved for
 * public release and unlimited distribution. Please see Copyright notice
 * for non-US Government use and distribution.
 * This Software includes and/or makes use of Third-Party Software each
 * subject to its own license.
 * DM24-0278
 */

/* SSVC code for graph building */
const _version = "6.1.2"
const _tool = "Dryad SSVC Calculator "+_version
var showFullTree = false;
/* The registryurl is now relative to local folder using symlink for convenience*/
const registry_url = "https://raw.githubusercontent.com/CERTCC/SSVC/refs/heads/main/data/json/ssvc_object_registry.json";
const SSVC = {"tool_version": _version, decision_points: [], decision_trees: []}
var diagonal,tree,svg,duration,root
var treeData = []
/* Default color array of possible color options
["#28a745","#ffc107","#EE8733","#dc3545","#ff0000","#aa0000","#ff0000"]

 */
var acolors = [  "#28a745", "#72b741", "#b0c13f", "#e6be3d", "#ffc107",
		 "#fba145", "#f37d4f", "#e65b53", "#d93f4e", "#dc3545"];
var lcolors = {};
var ssvc_short_keys = {};
/* These variables are for decision Selection schema */
var export_schema = { };
var valueselect_schema = { "timestamp": "2025-08-24T15:05:00Z",  "schemaVersion": "2.0.0", "target_ids": [], "selections": [], "decision_point_resources" : [], "references": []};
/* If a new analysis is being done use this for export */
var current_score = [];
var current_schema = "SSVC_Computed.schema.json";
/* A dictionary of elements that are children of a decision point*/
var ischild = {};
var isparent = {};

/* Default keyword for final step in the tree will be Decision with 
   class .Decision for rendering */
var final_keyword = "Decision";
/* Outcome of the final decision when a SSVC value has been calculated*/
var final_outcome = "Unknown";

/* plparts is a permalink divided into its parts */
var plparts = [];

/* Extend jQuery to support simulate D3 click events */
jQuery.fn.simClick = function () {
    this.each(function (i, e) {
	var evt = new MouseEvent("click");
	e.dispatchEvent(evt);
    });
};
function check_all(ev) {
    const mdiv = ev.target.parentElement.parentElement;
    const els = $(mdiv).find('input[type="checkbox"].dp_input');
    const dto = $(mdiv).find('input[type="checkbox"].dt_outcome');
    els.each(function(_,el) {
	el.checked = true;
    });
    show_full_tree();
    dto.each(function(_,dinput) {
	outcome_set(dinput, true);
    });
}
function export_optional(show) {
    if(show)
	$('tr.export-optional').removeClass("d-none");
    else
	$('tr.export-optional').addClass("d-none");	
}
function reset_form() {
    /* This is to clear stupid Firefox cached form values*/
    $('select').prop('selectedIndex',0);	    
    $('input[type="file"]').hide();
    $('input').val('');
    $('select').prop('selectedIndex',0);
    $('input[type="file"]').hide();
}
function select_add_option(s, opt, txt) {
    var q = s.find('option').toArray().findIndex(function(x) {
	if(x.value == opt) {
	    x.selected = true;
	    return true; }
    });
    if(q < 0) {
	s.append($('<option/>')
		 .attr({value: opt,selected: true})
		 .text(txt || opt));
    };
}
function arrayReduce(arr,n) {
    if(n > arr.length)
	return arr.concat(Array(n-arr.length).fill(arr.at(-1)))
    return arr.filter(function(_,i) {
        if (i === 0 || i === arr.length - 1) return true;
        const step = (arr.length-1)/(n-1);
        for (let j = 1; j < n - 1; j++) 
            if (Math.round(j * step) === i)
		return true;
        return false;
    });
}

$(function () {
    /* document.ready() */
    reset_form();
    let displayTree = "Deployer Patch Application Priority";
    let query = "";
    try {
        query = (window.top && window.top !== window.self)
            ? (window.top.location.search || window.top.location.hash.substring(1))
            : "";
    } catch (e) {
        query = "";
    }
    query = query || window.location.search || window.location.hash.substring(1);
    const urlParams = Object.fromEntries(new URLSearchParams(query));
    const treeParam = urlParams.tree || urlParams.defaultTree || urlParams.displayTree || urlParams.display;
    if (treeParam) displayTree = treeParam;
    $('#topalert').width($('main').width());
    window.onresize = function() { $('#topalert').width($('main').width())}
    $.getJSON(registry_url).done(function(registry) {
	let displayTreeObj;
	if (registry.types && registry.types.DecisionPoint &&
	    registry.types.DecisionPoint.namespaces) {
	    const namespaces = registry.types.DecisionPoint.namespaces;
	    for (const nsKey in namespaces) {
		const namespace = namespaces[nsKey];
		if (namespace.keys) {
		    for (const key in namespace.keys) {
			const keyEntry = namespace.keys[key];
			if (keyEntry.versions) {
			    for (const version in keyEntry.versions) {
				const versionEntry = keyEntry.versions[version];
				if (versionEntry.obj && versionEntry.values) {
				    let mdata = {data: versionEntry.obj};
				    SSVC.decision_points.push(mdata);
				}
			    }
			}
		    }
		}
	    }
	}
	if (registry.types && registry.types.DecisionTable &&
	    registry.types.DecisionTable.namespaces) {
	    const namespaces = registry.types.DecisionTable.namespaces;
	    for (const nsKey in namespaces) {
		const namespace = namespaces[nsKey];
		if (namespace.keys) {
		    for (const key in namespace.keys) {
			const keyEntry = namespace.keys[key];
			if (keyEntry.versions) {
			    for (const version in keyEntry.versions) {
				const versionEntry = keyEntry.versions[version];
				if (versionEntry.obj && versionEntry.obj.decision_points) {
				    let mdata = {data : versionEntry.obj, displayname: versionEntry.obj.name + " (" + versionEntry.obj.version + ")",
						 id: nsKey + ":" + key};
				    SSVC.decision_trees.push(mdata);
				}
			    }
			}
		    }
		}
	    }
	}
	/* displayTree is namespace:KEY (last listed version), namespace:KEY:version, or part of a tree name */
	let match = SSVC.decision_trees.findLastIndex(t => t.id === displayTree || t.id + ":" + t.data.version === displayTree);
	if (match < 0) match = SSVC.decision_trees.findLastIndex(t => t.data.name.indexOf(displayTree) > -1);
	if (match > -1) {
	    SSVC.decision_trees[match].selected = true;
	    displayTreeObj = SSVC.decision_trees[match].data;
	}
	if (!displayTreeObj) {
	    if (SSVC.decision_trees.length === 0) {
		topalert("No decision trees found in registry","danger");
		return;
	    }
	    SSVC.decision_trees[0].selected = true;
	    console.warn("Warning: no matching decision tree found; loading the first one");
	    displayTreeObj = SSVC.decision_trees[0].data;
	}
	parse_json(displayTreeObj);
	SSVC.decision_trees.forEach(function(dpd, i) {
	    $('#tree_samples').append($('<option>')
				      .attr({value: i, selected: dpd.selected})
				      .text(dpd.displayname));
	});
    });

});
var raw = [];

document.onkeyup = function(evt) {
    evt = evt || window.event;
    if (evt.keyCode == 27) {
	console.log("Escape hit")
	$('.tescape').fadeOut()
    }
}
function cve_table_toggle() {
    $('#cve_table').toggleClass('d-none');
    if($('#cve_table').hasClass('d-none'))
	$('#table_toggle').html("&#8853;");
    else
	$('#table_toggle').html("&#8854;");
}
function tooltip_cycle_through() {
    var tips = ['#dt_start','#dt_full_tree','#dt_clear'];
    $(tips[0]).tooltip('show');
    var itip = 1;
    var ix = setInterval(function() {
	$('button').tooltip('hide');
	$(tips[itip]).tooltip('show');
	itip++;
	if(itip > tips.length) {
	    clearInterval(ix);
	    $('button').tooltip('dispose');
	}
    },1300);
}
function dynamic_mwb(w) {
    /* Disable buttons temporarily */
    $('.complex button').attr('disabled',1);
    var mwbid = $(w).data('tid');
    var pmwbid = '#'+mwbid;
    var mpdata = $(pmwbid).data('parent');
    var mcdata = {}
    $(pmwbid+' select').each(
	(i,k)  => {
	    var opchoice = $(k).val();
	    var cdata = $(k).data('moptions');
	    if('label' in cdata) {
		/* Global variable for export then local var*/
		var tscore = {};
		tscore[cdata['label']] = opchoice;
		mcdata[cdata['label']] = opchoice;
		current_score.push(tscore);
	    } else {
		console.log("Error cannot find relationship information with label");
	    }
	});
    var keys_match = Object.keys(mcdata).length
    var result = "Unknown/Error";
    var soptions = mpdata.options
    find_score:
    for(var i=0; i<soptions.length; i++) {
	if('child_combinations' in soptions[i]) {
	    var spt = soptions[i]['child_combinations'];
	    for(var j=0; j<spt.length; j++) {
		var current_match = {};
		for(var k=0; k < spt[j].length; k++) {
		    if(('child_label' in spt[j][k]) && (spt[j][k].child_label in mcdata)) {
			var spk = spt[j][k]
			var myopt = mcdata[spt[j][k].child_label];
			if(spk.child_option_labels.findIndex(
			    x => x == myopt) > -1) {
			    current_match[spt[j][k].child_label] = 1;
			    if(Object.keys(current_match).length == keys_match) {
				result = soptions[i].label;
				break find_score;
			    }
			}
		    }
		}
	    }
	}
    }
    $(pmwbid+' .wscore').html(result);
    $(pmwbid+' .wsdiv').show();
    $('circle[nameid="'+result.toLowerCase()+'"]').parent().simClick();
    $(pmwbid+' .wsdiv').fadeOut('slow');
    setTimeout(function() {
	$('.complex').modal('hide');
	$('.complex button').removeAttr('disabled');
    }, 400);
    return result;
}
function export_show(novector) {
    $('.cover-container').css({opacity:0.5,pointerEvents:"none"});
    $('#exporter').removeClass('d-none');
    $('#exporter input').each(function(_,inp) {
	inp.value = "";
    });
    
    $('#exporter .timestamp').val((new Date()).toISOString());
    $('#exporter .duplicated').remove();
    let vuls = $('#evaluate_section > div');
    let resources = $('.export-optional > td > div');
    let diff = vuls.length - resources.length;
    if (diff > 0) {
	let pr = resources[0].parentElement;
	for (let i = 0; i < diff; i++) 
            pr.appendChild(resources[0].cloneNode(true));
    } else if (diff < 0) {
	for (let i = resources.length - 1; i >= vuls.length; i--) 
            resources[i].remove();
    }
    resources = $('.export-optional > td > div');
    for(let i=0; i<vuls.length; i++) {
	const vuel = vuls[i].querySelector('.vuid')
	let span = resources[i].querySelector('.vulninfo');
	if(vuel && span) {
	    if(vuel.value)
		span.innerText = vuel.value;
	    else
		span.innerText = String(i);
	}
    }
}
function export_close() {
    $('.cover-container').css({opacity:1.0,pointerEvents:"revert"})
    $('#exporter').addClass('d-none');
}
function make_ssvc_vector() {
    console.log($('.exportId').val());
    var tstamp = new Date()
    var labels = current_score.map(x => Object.keys(x)[0]);
    var vals = current_score.map((x,i) => x[labels[i]]);
    labels.push(final_keyword);
    /* last node in graph */
    var final_outcome =  $('#graph svg g.node text:last').text();
    /* If final_outcome is empty look for analyst mode value */
    if($('#graph-ungraph').val() == "Analyst" || (!final_outcome)) {
	final_outcome = $('h4.hfinal').html();
    }
    vals.push(final_outcome);
    /* SSVCv2/Ps:Nm/T:T/U:E/1605040000/
       For a vulnerability with no or minor Public Safety Impact, 
       total Technical Impact, and efficient Utility, 
       which was evaluated on Nov 10, 2020. */
    var computed = "SSVCv2/"
    var ochoice =  labels.map((k, i) => {
	var ox = {}
	ox[k] = vals[i]
	var lhs = k[0].toUpperCase()
	if (k in ssvc_short_keys)
	    lhs = ssvc_short_keys[k]
	var rhs = vals[i][0].toUpperCase()
	if(vals[i] in ssvc_short_keys)
	    rhs = ssvc_short_keys[vals[i]]
	computed = computed + lhs+":"+rhs+"/"
	return ox
    })
    /* Save the ochoice object for Export to JSON*/
    $('.exportActive .Exporter').attr('data-ochoice',JSON.stringify(ochoice))
    /* new Time string will be ISO 8601 "2021-09-28T21:46:38Z"
       q=new Date().toISOString().replace(/\..*$/,'Z') */
    /* computed = computed + String(parseInt(tstamp.getTime()/1000))+"/" */
    var q = new Date().toISOString().replace(/\..*$/,'Z');
    computed = computed+q+"/"
    $('.ssvcvector').html(computed);
    return computed;
}    
function export_tree() {
    /* First column is the decision in this tree */
    var toptions = []
    var yhead = [final_keyword]
    var yprops = {}
    export_schema.decisions_table = raw.filter(x => {
	if (x.name.split(":").length > 4)
	    return true
	else {
	    var t = x.name.split(":")[0]
	    if(!(t in yprops)) {
		yprops[t] = 1
		yhead.push(t)
	    }
	    return false
	}
    }).map(x => x.name.split(":").
	   reduce((z,y,i) => {
	       z[yhead[i]] = y
	       if(!toptions[i]) {
		   toptions[i] = [{label: y, definition: y}]
	       }
	       else if (!toptions[i].find(t => t.label == y))
		   toptions[i].push({label: y, definition:y})
	       return z
	   },{}))
    /* Now the decision points should be moved to the end of the array */
    yhead.push(yhead.shift());
    toptions.push(toptions.shift());
    export_schema.decision_points = yhead.map((a,i) => {
	var ax = {label: a, decision_type: "simple", options: toptions[i]};
	return ax;
    })
}
function simpleCopy(objin) {
    try {
	return JSON.parse(JSON.stringify(objin));
    } catch(err) {
	console.log("Perhaps not a JSON object",err);
	return {}
    }
}
function add_selection(value_selection,inp) {
    let h4 = inp.parentElement.parentElement.parentElement.childNodes[0];
    const dp = JSON.parse(h4.getAttribute("data-dp"));
    const valueSet = {key: inp.getAttribute("data-dpvkey"),
		      name: inp.value};
    let findex = value_selection.selections.findIndex(function(selectdp) {
	return selectdp.version == dp.version &&
	    selectdp.namespace == dp.namespace &&
	    selectdp.key == dp.key
    });
    if(findex > -1) {
	value_selection.selections[findex].values.push(valueSet)
    } else {
	value_selection.selections.push({values:[valueSet],
					 name: inp.name,
					 version: dp.version,
					 namespace: dp.namespace,
					 definition: dp.definition,
					 key: dp.key});
    }
}
function duplicate(li) {
    const lastli = li.parentElement.lastElementChild;
    if(li.dataset.xdelete == "delete") {
	return lastli.remove();
    }
    const nli = lastli.cloneNode(1);
    nli.querySelectorAll("input").forEach(function(inp) {
	let regex = new RegExp("^([^\-]+)\-([0-9]+)\-([^\-]+)$")
	inp.name = inp.name.replace(regex,function() {
	    let args = Array.from(arguments);
	    if(args.length > 2 && args[2].match(/^[0-9]+$/)) {
		let incr = parseInt(args[2]) + 1;
		args[2] = incr;
		/*Remove first and last two elements */
		return args.slice(1,-2).join("-");
	    }
	    return inp.name
	});
    });
    const btn = nli.querySelector("button");
    if(btn) {
	btn.innerHTML = "&#8854";
	btn.style.color = "red";
	nli.dataset.xdelete = "delete";
	nli.classList.add("duplicated");
	li.parentElement.appendChild(nli);
    }
}

function export_json() {
    let oexport = {};
    let value_selections = [];
    let add_outcome = $('#exporter input[name="include_outcome"]').is(':checked');
    let download_filename = "SSVC_" + (new Date()).toISOString().replace(":","-")  + "_json.txt"
    let export_options = [];
    if($('.export-resources').is(':checked')){
	export_options = Array.from($('.export-optional > td > div'));
	let includetree = $('#exporter .includetree').is(':checked');
	if (includetree) {
	    if(export_schema.current_tree &&
	       export_schema.current_tree.schemaVersion == "2.0.0") {
		oexport['decision_tree'] = expot_schema.current_tree;
	    } else  {
		let rindex = $('#tree_samples').val();
		if(rindex.match(/^[0-9]+$/)) { 
		    let index = parseInt(rindex);
		    if(SSVC.decision_trees[index] && SSVC.decision_trees[index].data)
			oexport['decision_tree'] = SSVC.decision_trees[index].data;
		}
	    }
	}	
    }
    $('#evaluate_section > div').each(function(i,div) {
	value_selection = simpleCopy(valueselect_schema);
	value_selection.timestamp = $('#exporter .timestamp').val();
	div.querySelectorAll("input").forEach(function(inp) {
	    /* Add checks if outcome should be included*/
	    if(inp.classList.contains("dt_outcome") && (!add_outcome))
		return;
	    if(inp.classList.contains('vuid'))
		value_selection.target_ids.push(inp.value.toUpperCase());
	    else if(inp.checked && inp.hasAttribute("data-dpvkey"))
		add_selection(value_selection, inp);
	});
	/* If export_options is enabled go ahead and add them*/
	if(export_options[i]) {
	    export_options[i].querySelectorAll("input").forEach(function(inp) {
		if(inp.value) 
                    value_selection = set_deep(value_selection,inp.name,inp.value);
	    });
	}
	value_selections.push(value_selection);
    });
    value_selections.forEach(function(_,i) {
	['decision_point_resources','references'].forEach(function(res) {
	    if(!value_selections[i][res].length)
		delete value_selections[i][res];
	})
    });
    if(value_selections.length == 1)
	download_filename = "SSVC_" + value_selections[0].target_ids[0] +
	(new Date()).toISOString().replace(":","-")  + "_json.txt"
    oexport.evaluations = value_selections;
	
    var a = document.createElement("a")
    
    a.href = "data:text/plain;charset=utf-8,"+
	encodeURIComponent(JSON.stringify(oexport,null,2))
    a.setAttribute("download", download_filename)
    a.click()
    a.remove()
    export_close();
}

function readFile(input) {
    var file = input.files[0];
    var reader = new FileReader();
    reader.readAsText(file);
    reader.onload = function() {
	input.value = "";
	try {
	    if(input.id == "dtreecsvload") {
		if(file.name.match(/\.json$/i))
		    parse_json(reader.result)
		else
		    parse_file(reader.result, file.name);
	    }
	    else
		tsv_load(reader.result)
	}catch(err) {
	    reset_form();
	    topalert("Reading data in file as text failed, Sorry check format"+
		     " and try again!","danger")
	    console.log(err)
	}
    };
    
    reader.onerror = function() {
	console.log(reader.error);
	topalert("Reading data in file as text failed","danger")
    };
    
}
function topalert(msg,level) {
    if(!level)
	level = "info"
    var mw = $('#topalert').parent().width()
    $('#topalert').width(String(mw)+"px");
    $('#topalert').html(msg).removeClass().addClass("alert alert-"+level,msg).fadeIn("fast",function() {
	$(this).delay(2000).fadeOut("slow"); })
}
/* Write ?tree=<id> to the address bar (the embedding docs page's, when in an iframe),
   so the URL links back to the selected tree */
function update_tree_url(id) {
    let win = window.top;
    try { win.location.href; } catch (e) { win = window; } /* cross-origin parent */
    const url = new URL(win.location.href);
    ["tree", "defaultTree", "displayTree", "display"].forEach(k => url.searchParams.delete(k));
    if (id) url.searchParams.set("tree", id);
    url.search = url.searchParams.toString().replace(/%3A/gi, ":"); /* keep ":" readable */
    win.history.replaceState(win.history.state, "", url);
}
function tree_process(w) {
    var ptree = $(w).val();
    if(!ptree)
	return;
    if(ptree == "import") {
	if(navigator.userAgent.indexOf("Chrome") < 0) {
	    $('#dtreecsvload').show();
	    $('#dtreecsvload').click();
	    topalert("Choose the file to upload below");
	} else 
	    $('#dtreecsvload').click();
	return;
    }
    update_tree_url(SSVC.decision_trees[ptree]?.id);
    if(ptree.match(/^\d+$/)) {
        const index = parseInt(ptree);
        if( index in SSVC.decision_trees && SSVC.decision_trees[index].data) {
            /* This is a SSVC.decision_point index find it and return */
            return parse_json(SSVC.decision_trees[index].data);
        }
    }
    if(ptree.indexOf("json:") == 0) {
        /* ptree itself is the payload with json: in the front*/
        return parse_json(JSON.parse(ptree.substring(5)));
    }
    $.get(ptree, function(idata) {
        if(ptree.match(/\.json$/i))
	    parse_json(idata)
	else
	    parse_file(idata)
	/* remove .json from the name. This method uses the file name */
	var ptree_name = ptree.replace(/\.[^\.]+$/,'')
	$('.cover_heading_append').html('('+ptree_name+')');
    });
}
function create_permalink(copyme){
    $('.permalink').removeClass('d-none');
    var purl = location.origin+location.pathname+"#"+
	$(".exportActive .ssvcvector").html()
    var uparts = [".ssvcvector",".exportId",".exportRole"]
    for (var i=0; i<uparts.length; i++) {
	if($(".exportActive "+uparts[i]).val()) {
	    purl = purl +"&"+$(".exportActive "+uparts[i]).val()
	}
    }
    $(".exportActive .permalink").html(purl);
    if(copyme)
	copym($(".exportActive .permalink")[0],true);
    else
	return purl;
}
function finish_permalink(pchildren) {
    if(pchildren && pchildren.length > 0) {
	var index = pchildren[0]['index']
	current_score.splice(index,0,...pchildren.map(x => {
	    var y = {};
	    y[x.childlabel] = x.childval;
	    return y;
	}));
    }
    var ptranslate = "translate(120,-250)"
    if(window.innerWidth <= 1000)
	ptranslate = "translate(30,-90) scale(0.4,0.4)"
    d3.select("#pgroup").transition()
	.duration(600).attr("transform", ptranslate)
    setTimeout(function() {
	export_show(true);
	if(plparts[0])
	    $('.exportActive .ssvcvector').html(plparts[0]);
	if(plparts[1])
	    $('.exportActive .exportId').val(plparts[1])
	if(plparts[2])
	    $('.exportActive .exportRole').val(plparts[2]);
	$('#biscuit').fadeOut()
    }, 800)
}
function permalink() {
    if(plparts.length < 1) {
	/* On a new tree being loaded without any permalinks just 
	 start_decision to become default behavior */
	dt_start();
	return;
    }
    if((plparts.length > 2) && (plparts[3] == "Analyst")) {
	$('#graph-ungraph').val('Analyst').trigger('change');	
    }
    try {
	var pchildren = [];
	var fm = plparts[0].split("/");
	if(fm.length < 3) {
	    console.log("Location hash has no valid preload paramenters");
	    return;
	}
	topalert("Now loading permalink URL parameters","success");
	dt_clear();
	dt_start();
	$('#biscuit').fadeIn();
	$(".complex").attr("data-override",1);
	/* "SSVCv2/E:A/V:S/T:T/M:H/D:C/1632171335/&CVE-2014-01-01&Coordinator"
	   OR 
	   "SSVCv2/E:A/V:S/T:T/M:H/D:C/2021-01-09/&CVE-2014-01-01&Coordinator" */	
	var sI = {}
	var last_precheck = false;
	/* Sort elements according to export_schema.decisions and run the simClicks */
	let sfm = export_schema.decision_points.reduce(function(x,y) {
	    let t = fm.filter(function(z) { return y.key == z[0] });
	    if(t.length == 1) x.push(t[0]);
	    else console.log("Error important decision is missing in vector "+y.key)
	    return x;
	},[]);
	/* Remove the last element which is the Decision itself*/
	sfm.pop();
	for(var i=0;i<sfm.length;i++) {
	    var dtup = sfm[i].split(":");
	    var fstep = export_schema.decision_points.filter(x => x.key == dtup[0]);
	    if(fstep.length != 1) {
		console.log("This decision point does not exist");
		console.log(dtup);
		continue;
	    }
	    var fopt = fstep[0].options.filter(x => x.key == dtup[1]);
	    if($('#graph-ungraph').val() == "Analyst") {
		if(fstep[0].decision_type == "complex") {
		    console.log("Complex decision in Analyst mode skip "+fstep[0].label);
		    /* If this is the last element then finish_permalink and add SSVC
		       Vector creation for Analyst mode with appropriate delay*/
		    if(i == sfm.length-1) {
			setTimeout(function() {
			    make_ssvc_vector();
			    finish_permalink(pchildren);
			},600*i);
		    }
		    continue;
		}
	    } else if(fstep[0].label in ischild) {
		console.log("This is a child decision in Graph mode do it later "+fstep[0].label);
		pchildren.push({
		    index: i-1,
		    childlabel: fstep[0].label,
		    childval: fopt[0].label
		});
		continue;
	    }
	    var precheck = fopt[0].label.toLowerCase();
	    var tag = fstep[0].label + ":" + precheck;
	    sI[tag] = setInterval(
		function(u,p,tag,last_precheck) {
		    var ptype = 'textPath';
		    if($('#graph-ungraph').val() == "Analyst")
			ptype = 'input';
		    var pselect = $(ptype+'.prechk-'+u+'[parentname="'+p+'"]');
		    if(pselect.length == 1) {
			pselect.simClick();
			clearInterval(sI[tag]);
			delete sI[tag];
			if(last_precheck)
			    finish_permalink(pchildren);
			return;
		    }
		},600*i,precheck,fstep[0].label,tag,i == sfm.length-1);
	}
	setTimeout(function() {
	    for (let k in sI) {
		console.log("Pending jobs incomplete after 20 seconds");
		console.log(k,sI[k]);
		clearInterval(sI[k]);
		delete sI[k];
		$('#biscuit').fadeOut();
	    }
	},20000)
	console.log(sI);
    } catch(err) {
	console.log(err);
	topalert("Failed to parse Permalink URL!","error");
    }
    /* Clear plparts so if the tree changes we are not relaoding it */
    plparts = [];
}
function process(w) {
    var cve = $(w).val()
    if(cve == "import") {
	if(navigator.userAgent.indexOf("Chrome") < 0) {
	    $('#cvetsvload').show()
	    topalert("Choose the file to upload below")
	} else 
	    $('#cvetsvload').click()
	return
    }
    var cve_data = $('#'+cve).data()
    if(!cve_data) {
	alert("Some error in loading this CVE data check the template and try again")
	return
    }
    dt_clear();
    $('#biscuit').fadeIn();
    dt_start();
    
    $('#cve_table tbody tr td').remove()
    var steps = ['Exploit','Virulence','Technical']
    var stimes = [1600,3200,5100]
    for(var i=0; i< steps.length; i++) {
	clickprocess(steps[i],cve_data,stimes[i])
    }
    $('#biscuit').fadeOut(4930)
    for(var k in cve_data)
	$('#cve_table tbody tr').append("<td class='d-temp'>"+cve_data[k]+"</td>")
    $('#table_toggle').show()
}
function clickprocess(tstep,cve_data,stime) {
    setTimeout(function() {
	if(tstep in cve_data) {
	    if($(".prechk-"+cve_data[tstep].toLowerCase()).length == 1) {
		$(".prechk-"+cve_data[tstep].toLowerCase()).simClick()
	    } else {
		console.log("Try again in a few seconds "+tstep)
	    }
	} else {
	    console.log("Some strange error "+tstep)
	    console.log(cve_data)
	}
    },stime)
}

function load_tsv_score() {
    $.get("sample-ssvc.txt",tsv_load);
}
function tsv_load(data) {
    var rmv = $('#cve_samples option:nth-child(n+3)').remove().length
    $('#cve_table thead tr th').remove()
    var y = data.split("\n")
    var heads = y.shift().split("\t")
    var scores = y.map(x => { return x
			      .split("\t")
			      .reduce((map,obj,i) => {
				  map[heads[i]] = obj; return map;
			      },{}) })
	.filter(x => 'CVE' in x && x.CVE.length > 3)
	.sort(function(a, b) { if(a.CVE < b.CVE) return -1; else return 1})
    for(var i=0; i<scores.length;i++) {
	if(!('CVE' in scores[i])) continue
	$('#cve_samples').append($("<option></option>")
				 .attr("id",scores[i].CVE)
				 .text(scores[i].CVE)
				 .data(scores[i]))
    }
    $('#cve_samples').removeClass("d-none").addClass("form-control cve_samples")
    for(var i=0; i<heads.length;i++)
	$('#cve_table thead tr').append("<th>"+heads[i]
					.replace(/(\([^)]+\))/,
						 '<br><span class="text-muted">$1</span>')+
					"</th>")
    if(rmv) 
	topalert("Loaded TSV CVE samples count of "+scores.length,"success")
}
function create_short_keys(x,uniq_keys) {
    /* If a key is provided for short_key representation use it 
       if not detect one using the last */
    if("key" in x) {
	ssvc_short_keys[x.label] = x.key
	return true;
    }
    else {
	var iuniq = 0
	ssvc_short_keys[x.label] = x.label[0].toUpperCase()
	while (x.label[iuniq] in uniq_keys) {
	    iuniq = iuniq + 1;
	    ssvc_short_keys[x.label] = x.label[iuniq].toUpperCase()
	}
	uniq_keys[x.label[iuniq]] = 1;
	/* Create a key if one does not exist for reference in the full
	   exported JSON */
	x["key"] = ssvc_short_keys[x.label];
    }
}
function schemaTransform(dtnew) {
    const dtobj = simpleCopy(dtnew);
    const dtold = {};
    let finalkey;
    if('outcome' in dtobj)
	finalkey = dtobj.outcome;
    if('decision_points' in dtobj) {
	dtold['decision_points'] = [];
	Object.entries(dtobj['decision_points']).forEach(function([k,dp]) {
	    dp.decision_type = "simple";
	    if(k == finalkey)
		dp.decision_type = "final";
	    dp.values.forEach(function(dv) {
		dv.label = dv.name;
		delete dv.name;
	    });
	    dp.options = dp.values;
	    delete dp.values;
	    dp.label = dp.name;
	    delete dp.name;
	    dtold.decision_points.push(dp);
	});
    }
    if('mapping' in dtobj) {
        dtold['decisions_table'] = [];
        dtobj.mapping.forEach(function(dvpair) {
            const dt = {}
            Object.entries(dvpair).forEach(function([k,v]) {
                const dp = dtnew.decision_points[k];
                const name = dp.name;
                for(let i=0; i< dp.values.length; i++) {
                    if('key' in dp.values[i] && dp.values[i].key == v)
			dt[name] = dp.values[i].name;
	        }
            });
            dtold['decisions_table'].push(dt);
        });
    }
    return dtold;

}
function evaluate_vuls() {
    $('#evaluate_section').toggle();
}
function outcome_set(dinput, enabled) {
    if(enabled) {	
	dinput.parentElement.style.opacity = 1.0;
	dinput.checked = true;
    } else {
	dinput.parentElement.style.opacity = 0.4;
	dinput.checked = false;
    }
}
function check_select(ev) {
    const input = ev.target;
    /* Container for this decision point */
    const dpContainer = input.parentElement.parentElement.parentElement;
    const groupContainer = dpContainer.parentElement;
    let valueSet = {};
    valueSet[final_keyword] = [];
    groupContainer.querySelectorAll('input[type="checkbox"].dp_input').forEach(function(xinput) {
	if(xinput.checked) {
	    if((xinput.name in valueSet) &&(!valueSet[xinput.name].includes(xinput.value)))
		valueSet[xinput.name].push(xinput.value);
	    else
		valueSet[xinput.name] = [xinput.value]
	}
    });
    export_schema.decisions_table.forEach(function(dt) {
	let matched = Object.keys(valueSet).every(function(key) {
	    if(key == final_keyword)
		return true;
	    if((key in dt) && (valueSet[key].includes(dt[key]))) {
		return true;
	    } else {
		return false;
	    }
	    console.log(key,dt[key],valueSet[key], matched);
	});
	if(matched && (!valueSet[final_keyword].includes(dt[final_keyword]))) {
	    valueSet[final_keyword].push(dt[final_keyword]);
	}
    });
    const outcomes = Array.from(groupContainer.querySelectorAll("input.dt_outcome"));
    groupContainer.querySelectorAll("input.dt_outcome").forEach(function(dinput) {
	if(!valueSet[final_keyword].includes(dinput.value)) {
	    outcome_set(dinput, false);
	} else {
	    outcome_set(dinput, true);
	}
    });
    /* Re-prune the whole tree from the state of every checkbox, walking the
       saved _schildren rather than the rendered nodes, so boxes can be
       toggled in any order and hidden branches stay in sync. */
    let unchecked = {};
    groupContainer.querySelectorAll('input[type="checkbox"].dp_input').forEach(function(xinput) {
	if(!xinput.checked) {
	    const dpdepth = parseInt($(xinput).data("dpdepth"));
	    if(!(dpdepth in unchecked))
		unchecked[dpdepth] = [];
	    unchecked[dpdepth].push(parseInt($(xinput).data("dpvdepth")));
	}
    });
    function prune_tree(xnode, depth) {
	if(!xnode._schildren) {
	    if((!xnode.children) || (!xnode.children.length))
		return;
	    xnode._schildren = Array.from(xnode.children);
	}
	const removeValues = unchecked[depth] || [];
	xnode.children = xnode._schildren.filter(function(_, vindex) {
	    return !removeValues.includes(vindex);
	});
	xnode._schildren.forEach(function(child) {
	    prune_tree(child, depth + 1);
	});
    }
    if(root && $("svg.mgraph").length) {
	prune_tree(root, 0);
	update(root);
    }
}
function process_ssvc(ssvc, winput) {
    /* Assume flat SSVC namespace for now */
    function same_value(a, b) {
	/* Exploitation 1.1.0 renamed "PoC" to "Public PoC", CVE records still say "poc" */
	const norm = v => v.toLowerCase().replace(/^public poc$/, "poc");
	return norm(a) == norm(b);
    }
    function set_ssvc(dpInput, ssvc) {
	dpInput.setAttribute("public-update", ssvc.data.timestamp);
	dpInput.setAttribute("public-provider", ssvc.provider);
	/* Update the title like Exploitation with this data*/
	try {
	    let h4 =  dpInput.parentElement.parentElement.parentElement.childNodes[0];
	    h4.setAttribute("title", "Updated using public provider "
			    + ssvc.provider +  " on " + ssvc.data.timestamp);
	    
	} catch (err) {
	    console.log(err);
	}
    }
    function reset_dp(dpInput) {
	/* Check if dpInput has been changed by logic above*/
	if(dpInput.checked && (!dpInput.hasAttribute("public-update"))) {
	    dpInput.click();
	} else if((!dpInput.checked) && dpInput.getAttribute("public-update")) {
	    dpInput.click();
	}
	/* below will also work but for readability above is better.
	   if (dpInput.checked !== Boolean(dpInput.getAttribute("public-update"))) {
	   dpInput.click();
	   }
	*/
    }
    let dpContainer = winput.parentElement.parentElement.nextSibling;
    if('data' in ssvc && 'schemaVersion' in ssvc.data) {
	/* Uses official SSVC schema*/
	if(ssvc.data.schemaVersion == "1-0-1") {
	    ssvc.data.selections.forEach(function(selection, i) {
		const match = 'input[name*="' + selection.name.toLowerCase() + '" i]';
		const dpInputs = dpContainer.querySelectorAll(match);
		dpInputs.forEach(function(dpInput) {
		    dpInput.removeAttribute("public-update");
		    selection.values.forEach(function(value) {
			if(same_value(value, dpInput.value)) 
			    set_ssvc(dpInput, ssvc);
		    });
		    reset_dp(dpInput);
		});
	    });
	}
    } else if(ssvc.data.version == "2.0.3") {
	ssvc.data.options.forEach(function(option) {
	    const name = Object.keys(option).pop().toLowerCase();
	    const value = Object.values(option).pop();
            const match = 'input[name*="' + name + '" i]';
            const dpInputs = dpContainer.querySelectorAll(match);
            dpInputs.forEach(function(dpInput) {
		dpInput.removeAttribute("public-update");
		try {
		    dpInput.parentElement.parentElement.parentElement.childNodes[0].removeAttribute("title");
		} catch(err) {
		    console.log(err);
		}		
		if(Array.isArray(value)) {
		    value.forEach(function(tvalue) {
			if(same_value(tvalue, dpInput.value)) 
			    set_ssvc(dpInput, ssvc);
		    });
		} else {
		    if(same_value(value, dpInput.value))
			set_ssvc(dpInput, ssvc);
		}
		reset_dp(dpInput);
	    });
	});
    }
}				 

function cve_get(ev) {
    const winput = ev.target;
    const checkbox = winput.parentElement.parentElement.querySelector("input[name='use_public']");
    if(checkbox && (!checkbox.checked))
	return;
    let api_url = "https://cveawg.mitre.org/api/cve/";
    const vuid = winput.value.toUpperCase();
    const ssvc = {};
    if(vuid.match(/^CVE-(1999|2\d{3})-(?!0{4})(0\d{3}|[1-9]\d{3,})$/)) {
	$.getJSON(api_url + vuid).done(function(cveJson) {
	    if(!('containers' in cveJson))
		return;
	    winput.removeAttribute("data-ssvc");
	    winput.setAttribute("data-cve", JSON.stringify(cveJson));
	    /* Match either cna or adp in that order for first SSVC record */
	    if(('cna' in cveJson.containers) &&
	       ('metrics' in cveJson.containers['cna']) &&
	       (cveJson.containers['cna'].metrics.length > 0)) {
		let provider = "cna";
		let cna = cveJson.containers['cna'];
		if(cna.providerMetadata && cna.providerMetadata.shortName)
                        provider = "cna:" + cna.providerMetadata.shortName;
		if(cna.metrics.some(function(metric) {
		    if(('other' in metric) && ('type' in metric.other) &&
		       (metric.other.type.toLowerCase() == "ssvc")) {
			ssvc['provider'] = provider;
			ssvc['data'] = metric.other.content;
			return true;
		    }
		})) {
		    winput.setAttribute("data-ssvc",JSON.stringify(ssvc));
		    process_ssvc(ssvc, winput);
		    return true;
		}
	    }
	    if('adp' in cveJson.containers) {
		if(cveJson.containers.adp.some(function(adp) {
		    let provider = "adp";
		    if(adp.providerMetadata && adp.providerMetadata.shortName)
			provider = "adp:" + adp.providerMetadata.shortName;
		    if(('metrics' in adp) && (adp.metrics.length > 0)) {
			return adp.metrics.some(function(metric) {
			    if(('other' in metric) && ('type' in metric.other) &&
			       (metric.other.type.toLowerCase() == "ssvc")) {
				ssvc['provider'] = provider;
				ssvc['data'] = metric.other.content;
				return true;
			    }
			});
		    }
		})) {
                    winput.setAttribute("data-ssvc",JSON.stringify(ssvc));
                    process_ssvc(ssvc, winput);
                    return true;
		}
	    }
	});
    } else {
	console.log("Not a CVE Record "+vuid);
    }
    /* https://cveawg.mitre.org/api/cve/CVE-2025-6241 */
}
function parse_json(xraw,paused) {
    $('.bcomplex').remove();
    $('.graphy').not('#zoomcontrol').show();
    $('#ungraph').addClass('d-none');
    $('#evaluate_section').html('');
    var zraw = [];
    isparent = {};
    var tm;
    if(typeof(xraw) == "string") 
	tm = JSON.parse(xraw)
    else
	tm = xraw
    if(('schemaVersion' in tm) && (tm.schemaVersion == "2.0.0")) {
	tm = schemaTransform(tm);
    }
    if('decision_tree' in tm) {
	/* This has a decision_tree and a score - a computed and provision
	   schemas together*/
	tm = tm.decision_tree;
    }
    tm.current_tree = xraw;
    /* Clear also non grphic trees */
    $('#ughtr').html('');
    $('#ugbtr').html('');
    $('.trcomplex').remove();
    if(!('decision_points' in tm)) {
	topalert("JSON schema has no decision_points","danger");
	return;
    }
    if(!('decisions_table' in tm)) {
	topalert("JSON schema has no decision table, we can't help you with that","danger");
	console.log(tm);
	return;
    }
    /* Save JSON for export*/
    export_schema = tm;
    /* This is temp key to find full child elements */
    var xkeys = {};
    /* Find array that are children as children will also have the decision 
       type simple */
    ischild = tm.decision_points.reduce(
	(x,y) => {
	    /* Use either key or label to create a hash of everyone */
	    
	    xkeys[y.label] = y;
	    if("key" in y)
		xkeys[y.key] = y.label;
	    /* Use either key or label to mark the xkeys to a child
	       decision tree */	    
	    if("children" in y) {
		console.log("Children for "+y.label);
		isparent[y.label] = [];
		y.children.map(z => {
		    var tx = z.label;
		    if(("key" in z) && (z.key != "")) {
			tx = xkeys[z.key];
		    }
		    isparent[y.label].push(xkeys[tx]);
		    x[tx] = 1;
		});
	    }
	    return x;
	},{});
    /* Check to make sure neither key nor label is in a ischild object */
    var x = tm.decision_points.filter(
	x => (!(x.label in ischild))).map(r => r.label);
    var y = tm.decisions_table;
    var yraw = [...Array(x.length)].map(u => []);
    var id = 1;
    var thash = {};
    var decisions = tm.decision_points.filter(x => x.decision_type == "final");
    if('title' in tm)
	$('.cover_heading_append').text('('+tm.title+')');
    if(decisions.length != 1) {
	topalert("JSON schema has no decisions marked as final, assuming the last element is the \"Final\" decision.","warning");
	tm.decision_points[tm.decision_points.length - 1]['decision_type'] = "final";
	decisions = [tm.decision_points[tm.decision_points.length - 1]];
    }    
    final_keyword = decisions[0].label;
    for(var i=0; i<y.length; i++) {
	/* Decision table should have the "outcome" or "decision" fiel if not skip 
	   this entry */
	if(!(final_keyword in y[i]))
	    continue;
	var tname = y[i][final_keyword]+":"+x.map(t => y[i][t]).slice(0,-1).join(":")
	for( var j=0; j< x.length-1; j++) {
	    var tparent = x[x.length-2-j]+":"+x.slice(0,x.length-2-j).map(q => y[i][q]).join(":");
	    if(!(tname in thash))
		var yt = {name:tname.replace(/\:+$/,''),id:id++,parent:tparent.replace(/\:+$/,''),props:"{}",children:[]};
	    else
		continue;
	    thash[yt.name] = 1;
	    tname = tparent;
	    yraw[j].push(yt);	    
	}
    }
    
    for(var j=yraw.length; j> -1; j--)  {
	if(yraw.length > 0)
	    zraw = zraw.concat(yraw[j]);
    }

    /* Top or the first part of the tree data  */
    zraw[0] = {name:x[0],id:id+254,children:[],parent:null,props:"{}"};
    /* yraw[0].push({name:"Exploitation:",id:1024,children:[],parent:null,props:"{}"}) */
    raw = zraw;
    topalert("Decision tree JSON has been updated with "+raw.length+
	     " nodes, with "+y.length+" possible outcomes, You can "+
	     "use it now!","success");
    dt_clear();
    /* Create label fields if they exists*/
    var lastdiv = "";
    /* Unique keys for decision points*/
    var duniq_keys = {};
    /* unique keys for choices under decision points*/
    var ouniq_keys = {};
    lcolors = {};
    let evaluate_div = $("<div>").css({display: "flex","justify-content":"center"});
    tm.decision_points.map((x,index) => {
	let h4 = $("<h4>").text(x.label)
	    .css({"border-bottom": "2px solid aqua","font-size": "unset"})
	    .attr({"data-dp":JSON.stringify(x),title: x.label});
	const dpcol = $("<div>").append(h4);
	dpcol.css({display: "inline-block", padding: "2px",border: "2px solid aqua"});
	create_short_keys(x,duniq_keys);
	var options_data = {};
	const ocolors = arrayReduce(acolors, x.options.length);
	const h5 = document.createElement("h5");
	h5.innerText = x.label;
	var options_html = x.options.reduce((h,r,i) => {
	    const input = $("<input>").attr({type: "checkbox",
					     checked: true,
					     name: x.label,
					     value: r.label,
					     "data-dpvkey": r.key,
					     "data-dpdepth": index,
					     "data-dpvdepth": i});
	    const label = $("<label>").css({padding: '0px 0px 0px 2px',
							  margin: "0px"});
	    const ldiv = $("<div>").css({"text-align": "left",
					 "border": "1px solid steelblue",
					 "width": "fit-content",
					 "padding": "0px 8px 0px 8px",
					 "border-radius": "3px",
					 "margin-bottom": "3px"});
	    if(index == tm.decision_points.length -1) {
		lcolors[r.label] = ocolors[i];
		/* When colors are present assume white for font*/
		ldiv.css({"background": ocolors[i], color: "white"});
		input.addClass("dt_outcome").css({display:"none"});
	    } else {
		/* Decision Point Input */
		input.addClass("dp_input").click(check_select);
	    }
	    /* ADA compliant with id field*/
	    label.append(input);
	    label.append($("<span>").text(r.label));
	    dpcol.append(ldiv.append(label));
	    create_short_keys(r,ouniq_keys);
	    options_data[r.label] = r.definition;
	    var rlabel = r.label[0].toLocaleUpperCase()+r.label.substr(1);
	    var spclass = 'popup-'+safedivname(r.label);
	    var div_add = $('<div>').addClass('popupidiv '+ spclass)
		.append($('<b>').css({color:ocolors[i]}).text(rlabel))
		.append($('<span>').text(" " + r.definition))
		.append($('<hr>'));
	    return  h + div_add[0].outerHTML;
	}, h5.outerHTML)
	evaluate_div.append(dpcol);
	var hdiv = safedivname(x.label)
	if($("."+hdiv).length != 1) {
	    $("."+hdiv).remove();
	    $('body').append($('<div/>').addClass("d-none "+hdiv));
	}
	$("."+hdiv).html(options_html);
	if(x.label in isparent) {
	    /* Save the entier decision object in data parent value*/
	    var mwbid = "mwb-"+hdiv;
	    $('body').append($('#mwb').clone().attr('id',mwbid).addClass('bcomplex'));
	    var pmwbid = '#'+mwbid;
	    $(pmwbid).attr("data-parent",JSON.stringify(x));
	    $("."+hdiv+" h5").after("<p>(Complex Decision)</p>");
	    $(pmwbid+" h5").text(x.label + " (Cummulative Score)");
	    $(pmwbid+" .wbtable tr").remove();
	    isparent[x.label].forEach( (t,k) => {
		var stdiv = safedivname(t.label);
		var tselect = $("<select/>").addClass("form-control s-"+stdiv).
		    attr("data-moptions",JSON.stringify(t));
		t.options.forEach((v,l) => {
		    tselect.append($("<option/>").attr({
			"value":v.label}).text(v.label));
		});
		var tlabel = $("<span>").text(t.label+" ")
		    .append($("<a/>").attr({
			"class": "circletext",
			"onmouseover": "shwhelp(this)",
			"onmouseout": "hidediv(this)",
			"data-tdiv": stdiv,
			"href": "javascript:void(0)"
		    }).html("?"))
		var tr = $("<tr/>").append($("<td/>").append(tlabel)).
		    append($("<td/>").append(tselect));
		$(pmwbid+' .wbtable').append(tr);
		var addcontent = "<blockquote>Depends on "+String(k+1)
		addcontent += $("."+stdiv).html()+"</blockquote>";
		$('.'+hdiv).append(addcontent);
		$(pmwbid+' .btn-primary').removeAttr('onclick')
		    .attr({ 'data-tid': mwbid,'onclick': 'dynamic_mwb(this)'});
	    });
	}
	lastdiv = hdiv
	$("."+hdiv).attr("data-options",JSON.stringify(options_data));	
    });
    let cve_input = $("<input>").addClass("form-control vuid").attr({"placeholder":"CVE/Identifier"})
    cve_input[0].addEventListener('blur', cve_get);
    cve_input[0].addEventListener('keydown', function(ev) {
	if (event.key === 'Enter') 
	    cve_get(ev);
    });
    let cve_div = $("<label>").append(cve_input).css({padding: "0px 4px 0px 4px"});
    let autoscore_div = $("<label>").addClass("custom-control custom-switch d-inline-block").append($("<input>").attr({"type": "checkbox","name":"use_public","class": "custom-control-input","checked": true})).append($("<span>").addClass("custom-control-label").text(" Use public CVE API data").css("padding-right","3px")) 
    let check_allb = $("<button>").addClass("btn btn-danger").html("Check All").on("click",check_all);
    let line_div = $("<div>").append(cve_div).append(autoscore_div).append(check_allb);
    $('#evaluate_section').append($("<div>").css({border: "1px solid rgba(1,1,1,0.1)",
						  padding: "1px"}).append(line_div).append(evaluate_div));
    $("."+lastdiv).addClass("Decision");
    var classes = [];
    const ocolors = arrayReduce(acolors, decisions[0].options.length);    
    var decision_div = decisions[0].options.reduce((h,r,ir) => {
	var srlabel = safedivname(r.label);
	classes.push(srlabel);
	if(ocolors[ir]) {
	    r.color = ocolors[ir];
	} else {
	    r.color = "#fefefe";
	}
	return h + $("<div>").append($("<strong/>").addClass("decisiontab").
				     css({color:r.color}).text(r.label))
	    .append("&nbsp"+r.definition+"<hr>")
	    .addClass("popupidiv popup-"+srlabel)[0].outerHTML; 
    },"<h5>"+final_keyword+"</h5>");
    if($("."+classes[0]).length != 1) {
	$("."+classes[0]).remove();
	$('body').append($('<div/>').addClass("d-none "+classes[0]));
    }
    $("."+classes[0]).addClass(classes.join(" ")).html(decision_div);
    /* If a new tree is loaded and the user is in Simple mode
     just start simple mode decision */
    permalink();
    $('#dtreecsvload').hide();
}
function promptMultipleCVEs() {
    Swal.fire({
	title: 'Enter multiple CVEs',
	input: 'textarea',
	inputPlaceholder: 'CVE-2023-12345\nCVE-2024-67890\nCVE-2025-00001',
	inputAttributes: {'aria-label': 'Type CVEs here' },
	footer: '<label style="display:flex;align-items:center;gap:6px;"> ' +
	    '<input type="checkbox" id="swal-use-public-cve" checked><span>Use public CVE API data</span></label>',
	showCancelButton: true,
	confirmButtonText: 'Add CVEs',
	cancelButtonText: 'Cancel',
	preConfirm: (value) => {
	    let cves = value.split(/[\n,]+/).map(c => c.trim()).filter(Boolean);
	    let useAPI = document.getElementById('swal-use-public-cve').checked;
	    if (cves.length === 0) {
		Swal.showValidationMessage('Please enter at least one CVE');
		return false;
	    }
	    return { cves, useAPI };
	}
    }).then((result) => {
	if (result.isConfirmed && result.value) {
	    let cves = result.value.cves;
	    let useAPI = result.value.useAPI;
	    if(cves.length > 0) {
		if(cves.length > 1) 
		    $('#graph').hide();		
		let container = $('#evaluate_section');
		let currentDivs = container.children('div');
		let currentCount = currentDivs.length;
		if (currentCount > cves.length) {
		    currentDivs.slice(cves.length).remove();
		} else if (currentCount < cves.length) {
		    let template = currentDivs.first();
		    for (let i = currentCount; i < cves.length; i++) {
			template.clone(true).appendTo(container);
		    }
		}
		container.children('div').each(function (i) {
		    $(this).find('input[name="use_public"]').attr("checked",useAPI);
		    let cve_input = $(this).find('.vuid').val(cves[i]);
		    cve_get({target: cve_input[0]});
		});
	    } 
	}
    });
}
function shwhelp(w) {
    var iconPos = w.getBoundingClientRect();
    var tm = $(w).data('tdiv');
    var leftpos = String(iconPos.right + 10) + "px"
    if(window.innerWidth - iconPos.right < iconPos.right) {
	/* right half of screen, move left position */
	leftpos = String(iconPos.left - $('#mpopup').width()) +"px"
    }
    if(tm) {
	$('#mpopup').css({left: leftpos,
			  top:(window.scrollY + iconPos.top - 20) + "px"});
			  
	$('#mpopup').html($('.'+tm).html())
	$('.complex').on('hidden.bs.modal', function (e) {
	    $('#mpopup').hide();
	})
    }
    $('#mpopup').show();
}


function safedivname(instr) {
  const uriEsc = encodeURIComponent(instr);
  const base64 = btoa(
    uriEsc.replace(/%([0-9A-F]{2})/g, (_, p) =>
      String.fromCharCode(parseInt(p, 16))
    )
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  let h = 0x811c9dc5;
  for (let i = 0; i < instr.length; i++) {
    h ^= instr.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const hash = (h >>> 0).toString(36);
  const prefix = base64.slice(0, 24);
  return "d-" + prefix + "-" + hash;
}


function create_export_schema_dtable(yi,x) {
    export_schema.decisions_table.push(yi.reduce((a,b,c) => {
	/* Add labels that do not exist */
	if(export_schema.decision_points[c]['options']
	   .filter(d => ('label' in d) && (d.label == b)).length != 1)
	    export_schema.decision_points[c]['options'].push({label: b, definition:b})
	a[x[c]] = b
	return a; },{}))
}
function uniquePrefix(str, used) {
    if(!str)
	str = Math.random().toString(32).substr(2);
    let key = str[0];
    let j = 2;
    while (used[key]) {
        key = str.substr(0, j);
        j++;
    }
    used[key] = str;
    return key;
}
function parse_file(xraw, filename) {
    if (!filename) filename = "file";

    const namespace = "x_example.test#importedfile";
    const version = "1.0.0";
    const schemaVersion = "2.0.0";

    const imported = {
        displayname: "Imported: " + filename + " at " + (new Date()).toLocaleString(),
        data: {
            namespace: namespace,
            decision_points: {},
            mapping: [],
            name: "Imported file " + filename,
            key: "IMP_1",
            definition: "Imported file " + filename,
            version: version,
            schemaVersion: schemaVersion
        }
    };

    const xarray = xraw.split(/\r?\n/).filter(Boolean);
    const xr = xarray.map(x => {
        if (x.indexOf('","') > -1 && x[0] === '"' && x.at(-1) === '"') {
            x = x.substr(1, x.length - 2);
            return x.split('","');
        }
        return x.split(/[\t,]+/);
    });

    const headers = xr[0];
    const rows = xr.slice(1);

    let detect_version = "CSVv1";
    if (rows.every(row => !isNaN(row[0]))) {
	headers.shift();
	rows.forEach(row => row.shift());
	detect_version = "CSVv2";
    }

    /* ---- header key map (short + unique) ---- */
    const headermap = {};
    const headerKeys = headers.map(h => uniquePrefix(h, headermap));

    /* ---- create decision points once ---- */
    headerKeys.forEach((hkey, i) => {
        const dpkey = namespace + ":" + hkey + ":" + version;
        imported.data.decision_points[dpkey] = {
            key: dpkey,
            version: version,
            namespace: namespace,
	    name: headers[i],
            schemaVersion: schemaVersion,
            definition: headers[i], /* full header name */
            values: []              /* value objects */
        };

        if (i === headerKeys.length - 1) {
            imported.data.outcome = dpkey;
        }
    });

    /* ---- per-column value maps ---- */
    const valuemap = Array.from({ length: headers.length }, () => ({}));

    rows.forEach(row => {
        const rowMapping = {};

        row.forEach((value, i) => {
            const dpkey = namespace + ":" + headerKeys[i] + ":" + version;
            const seen = valuemap[i];
	    /* Safety net if value is empty make up some new value */
	    if(!value)
		value = Math.random().toString(32).substr(2);	    
            /* incremental prefix key for value */
            let key = value[0];
            let j = 2;
            while (seen[key] && seen[key] !== value) {
                key = value.substr(0, j);
                j++;
            }

            /* add new value to decision_point if needed */
            if (!(key in seen)) {
                imported.data.decision_points[dpkey].values.push({
                    key,               /* incremental prefix */
                    name: value,       /* display name */
                    definition: value /* textual description for SSVC schema */
                });
                seen[key] = value;
            }

            /* add mapping for this row */
            rowMapping[dpkey] = key;
        });

        imported.data.mapping.push(rowMapping);
    });
    topalert("Decision tree has been updated with "+
	     imported.data.mapping.length+" possible decisions using "+detect_version+" CSV/TSV file, You can use it now!","success");
    parse_json(imported.data);
    SSVC.decision_trees.push(imported);
    let opt_display = "Imported: " + filename +
	" (Index: " + String(SSVC.decision_trees.length) + ")";
    select_add_option($('#tree_samples'), String(SSVC.decision_trees.length - 1), opt_display);
    return imported;
}

function add_invalid_feedback(xel,msg) {
    $('.invalid-feedback').remove()
    $('.valid-feedback').remove()    
    if(msg == "")
	msg = 'Please provide valid data for '+$(xel).attr('name')
    var err = $('<div>').html(msg)
    $(xel).after(err)
    $(err).addClass('invalid-feedback').show()
    $(xel).focus()
}
function add_valid_feedback(xel,msg) {
    $('.invalid-feedback').remove()
    $('.valid-feedback').remove()        
    if(msg == "")
	msg = 'Looks good'
    var gdg = $('<div>').html(msg)
    $(xel).after(gdg)
    $(gdg).addClass('valid-feedback').show()
}
function verify_inputs() {
    var inputs=$('#main_table :input').not('button')
    for (var i=0; i< inputs.length; i++) {
	if(!$(inputs[i]).val()) {
	    if(!$(inputs[i]).hasClass("not_required")) {
		add_invalid_feedback(inputs[i],"")
		return false
	    }
	}
    }
    return true
}
function generate_uuid() {
    var uuid = Math.random().toString(16).substr(2,8)
    for (var i=0; i<3; i++)
	uuid += '-'+Math.random().toString(16).substr(2,4)
    return uuid+'-'+Math.random().toString(16).substr(2,12)
}

function togglehelp() {
    $('#mpopup').toggleClass("d-none");
    $('#frbcbx').prop("checked",$('#mpopup').hasClass("d-none"));
}

function draw_graph() {
    var margin = {top: 20, right: 120, bottom: 20, left: 120},
	width = 1060 - margin.right - margin.left,
	height = 800 - margin.top - margin.bottom
    if(showFullTree) {
	var add_offset = 0
	if(raw.length > 60 )
	    add_offset = (raw.length - 60)*5;
	height = 1300 - margin.top - margin.bottom + add_offset
    }
    duration = 750
    tree = d3.layout.tree()
	.size([height, width]);

    diagonal = d3.svg.diagonal()
	.projection(function(d) { return [d.y, d.x]; });

    var default_translate =  "translate(" + margin.left + "," + margin.top + ")"
    var svg_width = width + margin.right + margin.left
    var svg_height = height + margin.top + margin.bottom
    if(window.innerWidth <= 1000) {
	default_translate =  "translate(10,0) scale(0.75)"
	if(window.innerWidth <= 750)
	    default_translate =  "translate(30,0) scale(0.42)"
    }
    $('#zoomcontrol').removeClass('d-none').show();
    $('#zoomcontrol input').val(100);
    $('#graph').html($('<div>').attr({"id":"frbdiv"}).css({"position": "fixed","font-size": "x-small"})
			.on("click",togglehelp).append($('<input>')
						       .attr({"id": "frbcbx","type": "checkbox"})
						       .css({"width": "10px"}))
		     .append($('<span>').html("Hide help text")));
    $('#graph').append($('<button>')
        .attr({type: "button", id: "copyimage", title: "Copy the decision tree as an image"})
        .addClass("btn btn-sm btn-light border border-secondary")
        .css({position: "absolute", top: "5px", right: "5px"})
        .append($('<img>').attr({src: "icons8-copy-60.png", alt: ""}).css({width: "16px", "margin-right": "4px"}), "Copy")
        .on("click", copy_tree_image));
    svg = d3.select("#graph").append("svg")
	.attr("xmlns","http://www.w3.org/2000/svg")
	.attr("preserveAspectRatio","none")
	.attr("class","mgraph")
	.attr("width", svg_width)
	.attr("height", svg_height)
	.append("g")
	.attr("transform", default_translate)
	.attr("id","pgroup");

    root = treeData[0];
    root.x0 = height / 2;
    root.y0 = 0;

    update(root)

    d3.select(self.frameElement).style("height", "700px");
    /*
      var svgx = $('svg')[0].outerHTML
      $('#dlsvg').attr('href','data:image/svg+xml;charset=utf-8,'+ encodeURIComponent(svgx))
      $('#dlsvg').attr('download','SVG-'+timefile()+'.svg')
    */
}
function check_children(d,a,b) {
    if((d.children) && (d.children.length)) return a
    if((d._children) && (d._children.length)) return a
    return b
}
function update(source) {
    var i = 0
    /* Compute the new tree layout. */
    var nodes = tree.nodes(root).reverse()
    var links = tree.links(nodes)

    /* Normalize for fixed-depth. */
    nodes.forEach(function(d) { d.y = d.depth * 200;})

    /* Update the nodes… */
    var node = svg.selectAll("g.node")
	.data(nodes, function(d) { return d.id || (d.id = ++i); });

    /* Enter any new nodes at the parent's previous position. */
    var nodeEnter = node.enter().append("g")
	.attr("class", "node bof")
	.attr("transform", function(d) {
	    return "translate(" + source.y0 + "," + source.x0 + ")";	    
	})
	.attr("class", function(d) {
	    var finale = "";
	    if(!('children' in d)) 
		finale = " finale";
	    if('depth' in d)
		return "node depth-"+String(d.depth)+finale;
	    return "node depth-none";})
	.on("click", doclick)
	.on("contextmenu",dorightclick)
	.on("mouseover",showdiv)
	.on("mouseout",hidediv);
    nodeEnter.append("circle")
	.attr("r", 1e-6)
	.attr("class",function(d, i) {
	    if(!('children' in d))
		return "junction gvisible finale ";
	    return "junction gvisible"
	})
	.style("fill", function(d, i) {
	    if(d._children) return "lightsteelblue"
	    if(!('children' in d)) {
		/* Last node no children */
		var dname = d.name.split(":").shift();
		if(dname in lcolors) 
		    return undefined;
	    }
	    return undefined;
	}  );
    
    var font = "20px"
    if(showFullTree) 
	font = "18px"
    nodeEnter.append("text")
	.attr("x",function(d) { return check_children(d,"-55","+20") })
	.attr("y",function(d) { return check_children(d,"-37","0") })
	.attr("dy", ".35em")
	.attr("class",function(d) {
	    var fclass = d.name.split(":").shift().toLowerCase();
	    if(!('children' in d))	    
		return "gvisible prechk-"+fclass+" finale";
	    return "gvisible prechk-"+fclass;})
	.text(function(d) { return d.name.split(":")[0]; })
	.style("font-size",font)
	.style("fill", function(d) {
	    var t = d.name.split(":").shift();
	    var x;
	    if(t in lcolors)
		x = lcolors[t];
	    return x;
	})

    /* hidden circle */
    nodeEnter.append("circle")
	.attr("r","10")
	.attr("class","ghidden d-none")
	.style("fill","steelblue");


    /* Transition nodes to their new position. */
    var nodeUpdate = node.transition()
	.duration(duration)
	.attr("transform", function(d) { return "translate(" + d.y + "," + d.x + ")"; });

    nodeUpdate.select("circle")
	.attr("r", 10)
	.attr("sid",function(d) { return d.id;})
	.attr("nameid",function(d) { if(!d) return "1";
				     if(d.name) return d.name.split(":").pop();
				   })
	.style("fill", function(d) {
	    if(d._children) return "lightsteelblue"
	    if(!('children' in d)) {
		var dname = d.name.split(":").shift()
		if(dname in lcolors) 
		    return lcolors[dname];
	    }
	    return undefined;
	})
	.style("stroke",function(d) {
	    if(!('children' in d)) {
		var dname = d.name.split(":").shift()
		if(dname in lcolors) 
		    return undefined;
	    }	    
	    return "steelblue";
	})


    nodeUpdate.select("text")
	.style("fill-opacity", 1);

    /* Transition exiting nodes to the parent's new position. */
    var nodeExit = node.exit().transition()
	.duration(duration)
	.attr("transform", function(d) { return "translate(" + source.y + "," + source.x + ")"; })
	.remove();

    nodeExit.select("circle")
	.attr("r", 1e-6);

    nodeExit.select("text")
	.style("fill-opacity", 1e-6);

    /* Update the links… */

    var link = svg.selectAll("path.link")
	.data(links, function(d) { if(d.target) return d.target.id; });
    link.enter().insert("path","g")
	.attr("class", "link")
	.attr("id", function(d) { return 'l'+Math.random().toString(36).substr(3); })
	.attr("kdata", function(d) { return d.source.name.split(":").shift(); })
	.attr("ldata", function(d) { return d.target.name.split(":").pop(); })
	.attr("ldeep", function (d) { return d.target.name.split(":").length })
	.attr("csid",function(d) { return d.target.id;})    
	.attr("d", function(d) {
	    var o = {x: source.x0, y: source.y0};
	    return diagonal({source: o, target: o});
	});

    /* Transition links to their new position. */
    link.transition()
	.duration(duration)
	.attr("d", diagonal);

    /* Transition exiting nodes to the parent's new position. */
    link.exit().transition()
	.duration(duration)
	.attr("d", function(d) {
	    var o = {x: source.x, y: source.y};
	    return diagonal({source: o, target: o});
	})
	.remove();

    /* Stash the old positions for transition. */
    nodes.forEach(function(d) {
	d.x0 = d.x;
	d.y0 = d.y;
    });
    if(showFullTree === false) {
	var d = source;
	if(('depth' in d) && (!isNaN(parseInt(d.depth)))) {
	    $('g.depth-'+String(d.depth)+' .ghidden').addClass('d-none');
	    $('g.depth-'+String(d.depth)+' .gvisible').show();
	    $('g.depth-'+String(d.depth)).removeClass('opthide');
	    var idepth = String(parseInt(d.depth) + 1)
	    if($('g.depth-'+idepth).length > 0) {
		$('g.depth-'+idepth+' .ghidden').removeClass('d-none');
		$('g.depth-'+idepth+' .gvisible').hide();
		$('g.depth-'+idepth).addClass('opthide');
	    }
	}
    }
    setTimeout(update_links,1500);
    var xMin = d3.min(nodes, function(d) { return d.x; });
    var xMax = d3.max(nodes, function(d) { return d.x; });

    var yOffset = 90;
    var xOffset = -xMin + yOffset;
    svg.attr("transform", "translate(" + 100 + "," + xOffset + ")");
}
function pathclick(w) {
    var sid = $(this).attr("csid")
    if(sid) {
	$('circle[sid="'+sid+'"]').parent().simClick()
    }
}
function update_links() {
    /* d3.select("g").append("g").attr("class","pathlink").append("path").attr("d","M0,480C90,480 90,800 180,800").attr("class","link")
       <path class="link" id="mo7ejxrk19" ldata="low" d="M540,920C630,920 630,900 720,900"></path>
    */
    $('.pathlink').remove()
    var i = 0
    d3.selectAll("path.link").each(function(w) {
	var t = $(this);
	var id=t.attr("id");
	var xd = t.attr("d");
	var csid = t.attr("csid");
	var depth = parseInt(t.attr("ldeep")) || 0;
	var text = t.attr("ldata");
	var pname = t.attr("kdata");
	var xclass = "btext prechk-" + text;
	var mclass = $(this).attr("class");
	if((mclass) && mclass.indexOf("chosen") > -1) {
	    xclass += " chosen";
	}
	if(showFullTree)
	    xclass += " fullTree";
	d3.select("g")
	    .insert("g","path.link")
	    .attr("class","pathlink cdepth-"+String(depth)).attr("id","x"+id)
	    .append("path").attr("d",xd).attr("id","f"+id).attr("class","xlink");
	var doffset = parseInt(70 - (4-depth)*5.5);
	var yoffset = -10;
	if(showFullTree)
	    yoffset = -6;
	d3.select("g#x"+id).append("text").attr("dx",-6).attr("dy",yoffset).attr("class","gtext")
	    .append("textPath").attr("href","#f"+id).attr("class",xclass)
	    .attr("id","t"+id)
	    .attr("csid",csid)
	    .attr("parentname",pname)
	    .text(text).attr("startOffset",doffset+"%")
	    .on("click",pathclick)
	    .on("mouseover",showdiv)
	    .on("mouseout",hidediv);
    });
}
function showdiv(d) {
    var iconPos = this.getBoundingClientRect();
    var bgcolor = 'rgba(70, 130, 180, 1)';
    var name = "";
    var highlighter = "";
    var finale = false;
    if($(this).is('g')) {
	name = $(this).find("text").text();
    } else if($(this).is('circle')) {
	/* This should not happen.. */
	name = $(this).parent().find("text").text();
    } else if($(this).is('textPath')) {
	name = $(this).attr("parentname");
	highlighter = $(this).text();
    }
    if(showFullTree && $(this).hasClass('finale')) {
	highlighter = name;
	if($(this).is('text'))
	    highlighter = $(this).text();
    }
    
    if($(this).hasClass('opthide')) {
	/* find depth-n*/
	var idepth = Array.from(this.classList).find(a => a.indexOf("depth") == 0).replace("depth-","");
	var intdepth = parseInt(idepth);
	if(intdepth > 0) {
	    var pdepth = intdepth - 1;
	    var pgitem = $('g.depth-'+String(pdepth));
	    if(pgitem.length > 0) {
		name = pgitem.find("text").text()
		var csid = $(this).find("circle.junction").attr("sid");
		var gtext = $('textPath[csid="'+csid+'"]')
		if(gtext.length > 0) {
		    highlighter = gtext.text();
		}
		
	    }
	}
	
    }
    var addons = ''
    var safename = safedivname(name)
    /* Default left position*/
    var leftpos = String(iconPos.right + 10) + "px"
    if(window.innerWidth - iconPos.right < iconPos.right) {
	/* right half of screen, move left position */
	leftpos = String(iconPos.left - $('#mpopup').width()) +"px"
    }
    
    if($('.'+safename).length == 1) {
	$('#mpopup').html($('.'+safename).html())
	$('#mpopup').css({left: leftpos,
			  top:(window.scrollY + iconPos.top - 20) + "px",
			  display:"block"});
    }
    if(highlighter != "") {
	$('#mpopup .popupidiv').addClass('not-highlighted').removeClass('highlighted');
	var spclass = 'popup-'+safedivname(highlighter);
	$('#mpopup .'+spclass).addClass('highlighted');
	$('#mpopup blockquote').hide();
    } else {
	$('#mpopup blockquote').show();	
	$('#mpopup .popupidiv').removeClass('not-highlighted highlighted');
    }
}
function hidediv(d) {
    $('#mpopup').hide();
}
function checkclose() {
    /* */
    $('#mpopup').hide();
}
function tmp_dismiss_modal(w) {
    var current_modal_id = $('.modal.show').attr('id');
    $('.bcomplex').modal('hide');
    $('#tcummulative').data('mwbid',current_modal_id);
    $('#tcummulative').removeClass('d-none');
    setTimeout(function() {
	$('#tcummulative').addClass('d-none');
    },3000);
    
}
function show_complex() {
    var mwbid = $('#tcummulative').data('mwbid');
    $('#'+mwbid).modal();
}


function dorightclick(d) {
    return
}
function closeSiblings(d) {
    d.clickkill = true
    if (!d.parent) return; 
    var x = d.parent.children
    d.parent._children = d.parent.children
    d.parent.children = [d]
}
function revert(d) {
    var save_score = current_score.splice(0,d.depth);
    dt_clear();
    dt_start();
    var sI = {};
    for(var i=0; i< save_score.length; i++) {
	var nodename = Object.keys(save_score[i]).shift()
	var nodevalue = save_score[i][nodename];
	sI[nodename] = setInterval(
	    function(n,v) {
		/* $('[parentname="Exploitation"].prechk-none').simClick() */
		var selector = '[parentname="'+n+'"].prechk-'+v
		if($(selector).length == 1) {
		    $(selector).simClick();
		    clearInterval(sI[n]);
		    delete sI[n];
		    console.log("Cleared");
		    console.log(n,v);
		    console.log(sI);
		    return;
		} else {
		    console.log("Waiting");
		    console.log(n,v);
		}
	    },600*i,nodename,nodevalue);
    }
    console.log(d);
}
function doclick(d) {
    console.log(d);
    return;
    if(showFullTree === false) {
	hidediv();
	if(('clickkill' in d) &&
	   (d.clickkill === true)) {
	    if(('depth' in d) && (d.depth < current_score.length)) {
		var nodename = d.name.split(":").shift();
		if(confirm("Are you sure you want to revert the decision to Node: "+nodename+"?")) {
		    revert(d);
		    return;
		}
	    }
	    
	    console.log("We have reached this already ");
	    console.log(d);
	    return;
	} 
	if(d.parent && d.parent.name) {
	    /* Virulence:none means Exploitation(i.e., d.parent.name) => none*/
	    var dparent = d.parent.name.split(":").shift();
	    var thash = {};
	    thash[dparent] = d.name.split(":").pop();
	    current_score.push(thash);
	}
	$('.pathlink').remove();
	if('name' in d) {
	    var dnames = d.name.split(":");
	    var leftname = dnames.shift();
	    var rightname = dnames.pop();
	    if($('circle[nameid="'+rightname+'"]').length == 1) {
		if($('circle[nameid="'+rightname+'"]').attr("isfinal") == "1")
		    export_show(false);
	    }
	    if(leftname in isparent) {
		/* If mwb is overriden by permalink or full score reset 
		   it and ignore it*/
		console.log(leftname);
		if($(".complex").data("override") == 1) 
		    $(".complex").attr("data-override",0)
		else
		    $('#mwb-'+safedivname(leftname)).modal()
	    }
	}
	if('id' in d) {
	    var idl = $('[csid="'+d.id+'"]').attr("id")
	    d3.select('#f'+idl).attr('class','chosen link')
	    d3.select('#t'+idl).attr('class','chosen btext')		
	    d3.select('#'+idl).attr('class','chosen link')
	}
	if(d.parent) 
	    closeSiblings(d);
	/* Detect if there is a permalink that triggered and do not run export show*/
	if(('_children' in d) && (d._children.length == 0))
	    export_show(0);
    } 
    $('.pathlink').remove()    
    if (d.children) {
	d._children = d.children;
	d.children = null;
    } else {
	d.children = d._children;
	d._children = null;
    }
    update(d);
}

function grapharray(array){
    var map = {};
    for(var i = 0; i < array.length; i++){
	var obj = array[i];
	obj._children= [];

	map[obj.name] = obj;

	var parent = obj.parent || '-';
	if(!map[parent]){
	    map[parent] = {
		_children: []
	    };
	}
	map[parent]._children.push(obj);
    }
    return map['-']._children;
}

function grapharray_open(marray){
    var map = {};
    for(var i = 0; i < marray.length; i++){
	var obj = marray[i];
	obj.children= [];

	map[obj.name] = obj;

	var parent = obj.parent || '-';
	if(!map[parent]){
	    map[parent] = {
		children: []
	    };
	}
	map[parent].children.push(obj);
    }
    return map['-'].children;
}

function timefile() {
    var d = new Date();
    return d.getDate()  + "-" + (d.getMonth()+1) + "-" + d.getFullYear() + "-" +
	d.getHours() + "-" + d.getMinutes()
    
}
function showme(divid,vul_flag) {
    $('.scontent').hide()
    $(divid).show()
    if(vul_flag)
	$('#vuls').removeClass('d-none')
    else
	$('#vuls').addClass('d-none')
}

function dt_start() {
    current_score = [];
    showFullTree = true;
    $('svg.mgraph').remove();
    $('.exportActive .exportdiv').remove();
    var xraw = simpleCopy(raw);
    treeData=grapharray_open(xraw);
    draw_graph();
}
function dt_clear() {
    showFullTree = true;
    current_score = [];
    raw.map(x => {  x.children=[]; delete x._children;});
    /* Clear all graph to start */
    $('#zoomcontrol').hide();
    $('svg.mgraph').remove();
    $('#graph').html('');
}

function show_full_tree() {
    showFullTree = true;
    $('.exportActive .exportdiv').remove();
    $('svg.mgraph').remove();
    var xraw = simpleCopy(raw);
    treeData=grapharray_open(xraw);
    draw_graph();
}


function add_text(links) {
    var link = svg.selectAll(".link")
	.data(links)
	.enter()
	.append("g")
	.attr("class", "link");

    link.append("path")
	.attr("fill", "none")
	.attr("stroke", "#ff8888")
	.attr("stroke-width", "1.5px")
	.attr("d", diagonal);

    link.append("text")
	.attr("font-family", "Arial, Helvetica, sans-serif")
	.attr("fill", "Black")
	.style("font", "normal 12px Arial")
	.attr("transform", function(d) {
	    return "translate(" +
		((d.source.y + d.target.y)/2) + "," +
		((d.source.x + d.target.x)/2) + ")";
	})
	.attr("class",function(d) { return d.target.name.toLowerCase(); })
	.attr("dy", ".35em")
	.attr("text-anchor", "middle")
	.text(function(d) {
	    return d.target.name;
	});
}
function createHeaders(keys) {
    var result = [];
    for (var i = 0; i < keys.length; i += 1) {
	result.push({
	    id: keys[i],
	    name: keys[i],
	    prompt: keys[i],
	    width: 65,
	    align: "center",
	    padding: 0
	});
    }
    return result;
}
function set_deep(obj,prop,val) {
    /* For the Object obj set the property of a prop to val
       recursively. example set_deep({a:{b:{c:{"good"}}}},"a-b-c","bad")
       will return {a:{b:{c:{"bad"}}}} */
    if(typeof(obj) != "object")
	return undefined;
    let fobj = simpleCopy(obj);
    var x = fobj;
    let props = prop.split("-");
    let fprop = props.pop();
    for(var i=0; i<props.length; i++) {
	if(props[i] in x) {
	    x = x[props[i]];
	    continue;
	} else {
	    if(i+1 < props.length) {
		if (props[i+1].match(/^\d+$/))
		    x[props[i]] = [];
		else
		    x[props[i]] = {};
	    } else if (fprop.match(/^\d+$/))  {
		/* Last element and is an array */
		x[props[i]] = [];
	    } else {
		x[props[i]] = {};
	    }
	    x = x[props[i]];
	}
    }
    /* If the value is being set to be undefined then delete this property
       of this object */
    if(val === undefined) {
	if (fprop.match(/^\d+$/)) {
	    x.splice(parseInt(fprop),1);
	} else {
	    delete x[fprop];
	}
    } else {
	x[fprop] = val;
    }
    return fobj;
}
function deepsearch(obj,dir) {
    var xobj = obj
    var path = dir.split(".")
    for(var i=0; i<path.length; i++) {
	if(path[i] in xobj)
	    xobj = xobj[path[i]]
	else
	    return null
    }
    return xobj
}
function fake_pdf() {
    $('body').append($('<div>').addClass('exportActive'))
    $('.exportActive').append($('<input>').addClass('exportRole').val('developer'))
    $('.exportActive').append($('<input>').addClass('exportId').val('developer'))
    $('.exportActive').append($('<input>').attr({id:'contact',value:'developer'}))
    $('.exportActive').append($('<div>').addClass('ssvcvector').html('developer'))
    $('.exportActive').append($('<input>').addClass('includetree').attr({type: 'checkbox','checked':1}))
}
function export_pdf() {
    $('.Exporter').css({'pointer-events':'none'})
    var vul = $('#evaluate_section .vuid').val().toUpperCase();
    if((vul == "") || (vul.indexOf("CVE") < 0)) {
	createPDF(vul,"No further information available");
	console.log("No vul information such as CVE");
	return;
    }
    var cve_json_url = "https://cveawg.mitre.org/api/cve/"
    $.getJSON(cve_json_url+vul.toUpperCase()).done(function(d) {
	var f = deepsearch(d,"containers.cna.descriptions.0.value");
	if((!f) || (f == ""))
	    f = "No further information available"
	createPDF(vul,f);
    }).fail(function() {
	console.log("No CVE information available");
	console.log(arguments);
	$('.Exporter').css({'pointer-events':'all'});
    })


}
function createPDF(vulnerability,cveinfo) {
    var role = "Evaluator";
    var vulid = vulnerability;
    var includetree = true;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({putOnlyUsedFonts:true});
    let coord = "";
    if(export_schema.current_tree && export_schema.current_tree.definition) {
	coord = export_schema.current_tree.definition;
    }    
    if(vulnerability == "")
	vulnerability = "ID-Pending"
    var title = "SSVC score for "+vulnerability+" "+coord
    doc.setFont("helvetica", "bold");
    var q = doc.getStringUnitWidth(title)
    doc.text(title, 100-q*2.5, 10);
    var steps = current_score.map(x => Object.keys(x)[0]);
    var decisions = current_score.map((x,i) => x[steps[i]]);
    final_outcome =  $('#graph svg g.node text:last').text();
    /* If final_outcome is empty look for analyst mode value */
    if($('#graph-ungraph').val() == "Analyst" || (!final_outcome)) {
	final_outcome = $('h4.hfinal').html();
    }    
    decisions.push(final_outcome);
    /* Removing hard-coded "Decision" field so it is flexible*/
    steps.push(final_keyword);
    /* var steps=["Exploitation","Virulence","Technical Impact","Mission & Well-Being","Decision"] */
    /* var decisions = ["Active","Slow","Partial","Low","Track"] */
    var actions = []
    var xOffset = 20
    var yOffset = 30
    var cradius = 3
    var ysteps = 40

    /* fill: rgb(176, 196, 222);
       stroke: rgb(70, 130, 180);*/ 
    var ij = 0;
    for (var i=0; i< steps.length; i++) {
	if(steps[i] in ischild) {
	    console.log("Skipping this one as it is a child decision");
	    console.log(steps[i]);
	    continue;
	}
	var x = xOffset+ysteps*ij;
	doc.setLineWidth(1);
	doc.setFont("helvetica",'bold');
	doc.setDrawColor(70,130,180);
	doc.setFillColor(176, 196, 222);
	if(i == steps.length - 1) {
	    /* Last circle change color */
	    if(final_outcome in lcolors) {
		doc.setDrawColor(192,192,192);
		doc.setFillColor(lcolors[final_outcome]);
	    }
	    
	}
	doc.circle(x, yOffset, cradius, "FD");
        q = doc.getStringUnitWidth(steps[i])
	doc.setTextColor(0x11,0x3a,0x40);
	doc.setFontSize(12);
	doc.text(steps[i],x-q*2,yOffset-5);
	if (i < steps.length-1) {
	    /* Not Final decision */
	    doc.line(x+3,yOffset,x+3+34,yOffset)
	    doc.setTextColor(0x17,0xa2,0xb8);
	    doc.setFont("courier","bolditalic");
            doc.text(decisions[i],x+q*2,yOffset+4)
	}
	ij++;
    }

    doc.setFont("courier");
    doc.setFont("courier",'bolditalic')
    var lastx = xOffset+ysteps*(ij-1)+10
    if(final_outcome in lcolors)
	doc.setTextColor(lcolors[final_outcome])
    else
	doc.setTextColor(1,1,1)
    doc.text(final_outcome,lastx,yOffset+1);
    
    doc.setFont("helvetica",'bold');
    doc.setTextColor(0,0,0);
    doc.setFontSize(14);
    xOffset = 12;
    doc.text("Summary",xOffset,yOffset+13);
    doc.setFontSize(12);
    var vector_string = "SSVC v2"

    doc.setFont("helvetica","normal");
    doc.text("Recommendation:",xOffset,yOffset+20);    
    doc.text("SSVC Vector   :",xOffset,yOffset+25);
    doc.text("Timestamp:",xOffset,yOffset+30);
    doc.text("SSVC Role:",xOffset,yOffset+35);
    doc.text("Vulnerability Info:",xOffset,yOffset+40);

    doc.setFont("courier",'italic');
    var ycve = vulnerability.toUpperCase()
    if(ycve.indexOf("CVE") == 0) {
	var link = 'https://www.cve.org/CVERecord?id=' + ycve
	doc.setTextColor(0,0,255);
	doc.textWithLink(vulnerability, xOffset+40, yOffset+40, {url: link});
	doc.setLineWidth(0.5);
	doc.setDrawColor(0,0,255);
	doc.line(xOffset+40,yOffset+41,xOffset+40+33,yOffset+41)
	doc.setTextColor(0,0,0);
    } else {
	doc.text(vulnerability, xOffset+40, yOffset+40);
    }
    doc.text(vector_string,xOffset+40,yOffset+25);
    q = doc.getStringUnitWidth(vector_string)
    doc.addImage("icons8-copy-link-48-blue.png","PNG",60+q*4,yOffset+20,6,6);
    var purl = create_permalink(false);
    doc.link(61+q*4,yOffset+21,12,12,{url: purl});
    var timeprint = "";
    doc.setFont("courier",'italic');        
    if(vector_string.match(/\/[0-9]+\/$/)) {
	var ts = new Date(parseInt(vector_string.split('/').slice(-2,-1)[0]*1000));
	timeprint = ts.toGMTString().replace("GMT","UTC");
    } else {
	var tmsec = Date.parse(vector_string.split('/').slice(-2,-1)[0]);
	var ts = new Date(tmsec);
	timeprint = ts.toGMTString().replace("GMT","UTC");
    }
    doc.setFont("courier","bolditalic");    
    if(final_outcome in lcolors) {
	doc.setTextColor(lcolors[final_outcome]);
    }
    doc.text(final_outcome,xOffset+40,yOffset+20);
    doc.setTextColor(0,0,0);
    doc.setFont("courier",'italic');
    doc.text(timeprint,xOffset+40,yOffset+30);
    var role = coord;
    doc.text(role,xOffset+40,yOffset+35);
    var ynow = yOffset + 40
    if(cveinfo.length > 28) {
	/* Treat first line in a different way*/
	var ft = cveinfo.match(/.{1,27}(\s|$)/g);
	q = doc.getStringUnitWidth(vulnerability);	
	doc.text(ft[0],xOffset+40+q*4.4,ynow);
	ynow = ynow+5
	cveinfo = cveinfo.substr(ft[0].length);
	var f = cveinfo.match(/.{1,45}(\s|$)/g);
	for (var j = 0; j<f.length; j++) {
	    doc.text(f[j],xOffset+40,ynow);
	    ynow = ynow + 5
	}
    } else {
	ynow = ynow + 5
    }
    doc.setFont("helvetica",'bold');
    doc.setFontSize(14);
    doc.text("Details",xOffset,ynow);
    ynow = ynow + 7
    var t = []
    steps.forEach((x,i) => {
	var ix = $('.'+safedivname(x)).data('options');
	if(typeof(ix) != "object") return t.push("No information provided");
	else if(decisions[i] in ix) return t.push($("<div>").html(ix[decisions[i]]).text());
	return t.push("No information available")
    })
    doc.setFontSize(12);
    for(var i = 0; i < t.length; i++) {
	if(ynow > 280) {
	    doc.addPage("a4");
	    ynow = 20;
        }
	if(steps[i] in ischild) {
	    continue;
	}
	if(steps[i] in isparent) {
	    var q = isparent[steps[i]];
	    var istring = "This is a cummulative score of \"";
	    q.forEach(x => {
		if('label' in x) {
		    var t = current_score.forEach(
			(b) => {
			    if(x.label in b) {
				istring += x.label +"\" => \""+b[x.label]+"\" and "
			    }
			},"");
		    }
	    })
	    /* Replace the string with cummulative information */
	    t[i] = istring.slice(0,-5) + ".  Review the full SSVC tree for details."
	}
	doc.setFont("helvetica",'bold');
	doc.text(steps[i]+":",xOffset,ynow);
	q = doc.getStringUnitWidth(steps[i])
	
	doc.setTextColor(0x17,0xa2,0xb8);
	if(decisions[i] in lcolors)
	    doc.setTextColor(lcolors[decisions[i]]);
	doc.setFont("courier","bolditalic");
	doc.text(decisions[i],xOffset+q*4.8,ynow);
	doc.setTextColor(0,0,0);
	doc.setFont("courier",'normal');
	q = q + doc.getStringUnitWidth(decisions[i])

	var f = t[i].match(/.{1,45}(\s|$)/g);	
	doc.text("=> "+f[0],xOffset+q*5,ynow);
	if(t[i].length<= f[0].length) {
	    ynow = ynow + 10;
            continue;
	}	
	f = t[i].substr(f[0].length).match(/.{1,65}(\s|$)/g);
	for (var j = 0; j<f.length; j++) {
	    doc.setFont("courier",'normal')
	    ynow = ynow + 5;
            if(ynow > 280) {
		doc.addPage("a4");
		ynow = 20;
            }
	    doc.text(f[j],xOffset,ynow);
	}
	ynow = ynow +10;
    }
    doc.setFont("helvetica",'bold');
    doc.text("Contact:",xOffset,ynow);
    doc.setFont("courier",'normal');
    doc.text("SSVC Contact",xOffset+20,ynow);
    var safetime = ts.toGMTString().replace(/[^a-z0-9]+/ig,'-');
    var fulltree = includetree ? "-with-full-tree" : ""
    var dfilename = "SSVC-"+role+"-"+vulid+"-"+safetime+fulltree+".pdf";
    if(includetree) {
	doc.text("*** Decision Tree included in next page ***", xOffset, ynow+10);
	appendtree(doc,dfilename);
    } else  {
	doc.save(dfilename);
    }
    $('.Exporter').css({'pointer-events':'all'});
}
function sigmoid(flen) {
    var lasty = flen*(1/(1+Math.exp(0.5*8)));
    var p =[]
    for(var i=-8;i<8;i=i+0.3) {
	y = flen*(1/(1+Math.exp(-0.5*i)))
	p.push([0.8,y-lasty])
	lasty = y;
    }
    return p;
}
function sigmoid_connect(flen,xstart,yc,sl,m,doc) {
    /* sigmoid static set*/
    var ax = export_schema;    
    var lasty = flen*(1/(1+Math.exp(0.5*8)));
    var p = sigmoid(flen);
    doc.setLineWidth(0.6);
    doc.setDrawColor(70,130,180);
    doc.setFillColor(176, 196, 222);

    doc.lines(p,xstart,yc)
    if(sl) {
	doc.line(xstart,yc,xstart+40,yc);
	doc.setFont("courier",'normal');
	doc.setFontSize(10);
	doc.text(ax.decisions_table[1][m],xstart+24,yc-1)
    }
    f = p.map(x=> [x[0],-1*x[1]])
    doc.lines(f,xstart,yc)

    /*  Non edges nodes will use this color*/
    d_fillColor = "#b0c4de";
    d_drawColor = "#4682b4";
    circles.push([xstart,yc,3,"FD",d_drawColor,d_fillColor])
}
function find_nemos(cdp) {
    var xy = [[]];
    var clabels = cdp.children
    
    var [x,y] = export_schema.decision_points.reduce( (g,h) => {
	var m = clabels.findIndex((p) => h.label == p.label);
	if( m > -1) {
	    h.options.forEach((u) => {
		if(!g[m]) g[m] = [];
		g[m].push(u.label)
	    });
	}
	return g;
    }, [])
    cdp.options.forEach((d) => {
	d.child_combinations.forEach((p) => {
	    var j = -1,i = -1,is = [], js = [];
	    p.forEach((r) => {
		r.child_option_labels.forEach((s) => {
		    if(r.child_label == clabels[0].label)
			i = x.findIndex(m => m == s)
		    else
			j = y.findIndex(m => m == s)
		    if(i > -1)
			is.push(i)			
		    if(j > -1)
			js.push(j)
		})
		is.forEach((it)  => {
		    js.forEach((jt) => {
			if(!xy[it])
			    xy[it] = [];
			xy[it][jt] = d.label;
		    })
		})
	    })
	})
    })
    console.log(xy);
}    
function make_complex_table(cdp,doc,ynow,clabels) {
    /* Give it a complex decision point CDP */
    var xy = [[]];
    
    var [x,y] = export_schema.decision_points.reduce( (g,h) => {
	var m = clabels.findIndex((p) => h.label == p);
	if( m > -1) {
	    h.options.forEach((u) => {
		if(!g[m]) g[m] = [];
		g[m].push(u.label)
	    });
	}
	return g;
    }, [])
    cdp.options.forEach((d) => {
	d.child_combinations.forEach((p) => {
	    var j = -1,i = -1,is = [], js = [];
	    p.forEach((r) => {
		r.child_option_labels.forEach((s) => {
		    if(r.child_label == clabels[0])
			i = x.findIndex(m => m == s)
		    else
			j = y.findIndex(m => m == s)
		    if(i > -1)
			is.push(i)			
		    if(j > -1)
			js.push(j)
		})
		is.forEach((it)  => {
		    js.forEach((jt) => {
			if(!xy[it])
			    xy[it] = [];
			xy[it][jt] = d.label;
		    })
		})
	    })
	})
    })
    console.log(xy);    
    doc.setFont("helvetica","bold");
    doc.setFontSize(12);
    y.splice(0,0,"X")
    
    var headers = [];
    var cellwidth = parseInt(160/y.length);
    var fullwidth = cellwidth*y.length;
    for (var i = 0; i < y.length; i += 1) {
	var tf = {
	    name: y[i],
	    prompt: y[i],
	    width: cellwidth,
	    align: "center",
	    padding: 0
	}
        headers.push(tf);
    }


    var result = [y.reduce((a,f) =>{ a[f] = f; return a; },{})]
    var data = {}
    for (var i = 0; i < x.length; i += 1) {
	data[y[0]] = x[i];
	for(var j = 0; j < xy[i].length; j++) {
	    data[y[j+1]] = xy[i][j];
	}
        result.push(Object.assign({}, data));
    }
    doc.setFont("helvetica","bold");
    doc.setFontSize(14);
    doc.setFillColor("#c7c7c7")
    /* Horizontal title */
    doc.rect(50,ynow,120,15,"FD")
    
    doc.text(clabels[1],70,ynow+10)
    doc.setFillColor("#c7c7c7")
    /* verticular title */
    doc.rect(20,ynow,30,17.5*y.length,"FD")
    ynow = ynow +15;
    if(clabels[0].length > 8) {
	clabels[0] = clabels[0].replace(" ","\n");
    }
    doc.text(clabels[0],21,ynow+15,0)
    doc.setFont("courier","italic");
    doc.setFontSize(10);
    doc.table(50, ynow, result, headers, { autoSize: false,
					   printHeaders:false });
    return ynow+55;
}

function appendtree(doc,dfilename) {
    /* Add the full tree in colorful fashion to the current data*/
    doc.addPage("a4");
    window.circles = [];
    var ax = export_schema;
    doc.setFontSize(16);
    doc.setFont("helvetica",'bold');
    doc.setTextColor(0);
    let coord = "";
    if(export_schema.current_tree && export_schema.current_tree.definition) {
	coord = export_schema.current_tree.definition;
    }
    doc.text("Full SSVC Tree " + coord,10,10);
    
    /* top left corner */
    var tlc = 180;
    var gap = 8;
    /* Mark the children that should be ignored */
    var mdecision_points = ax.decision_points.filter(
	x => (!(x.label in ischild)))
    
    for(var index=0; index < ax.decisions_table.length; index++) {
	var yc  = 10+gap*index ;
	var fillColor = "#b0c4de";
	var drawColor = "#4682b4";
	/* Gloabl values to sigmoid_connect can also use it*/
	var m = ax.decisions_table[index][final_keyword];
	doc.setFontSize(10)
	doc.setFont("courier",'bold');
	doc.setTextColor(0);
	if(m in lcolors) {
	    doc.setTextColor(lcolors[m]);
	    fillColor = lcolors[m];
	    drawColor = "#505050";
	}
	/* This text is outcome in plain english like Defer, Scheduled etc.*/
	doc.text(m,tlc+5, yc)
	if(index%3 == 1 && mdecision_points.length >= 2) {
	    doc.setFont("helvetica",'bold');
	    doc.setTextColor(0)
	    doc.setFontSize(12)
	    m = mdecision_points[mdecision_points.length-2]['label']
	    doc.text(m,tlc-55, yc-5)
	    yc = 10+gap*index ;
	    sigmoid_connect(8,tlc-40,yc,1,m,doc)
	    doc.setFont("courier",'normal');
	    doc.setFontSize(10);
	    doc.text(ax.decisions_table[0][m],tlc-10,yc-7,12)
	    doc.text(ax.decisions_table[2][m],tlc-10,yc+5,-12)
	}
	if(index%6 == 3 && mdecision_points.length >= 3) {
	    doc.setTextColor(0)
	    /* (r,flen,xstart,yc) */
	    doc.setFont("helvetica",'bold');
	    doc.setFontSize(12)
	    m = mdecision_points[mdecision_points.length-3]['label']
	    doc.text(m,tlc-95, yc-8)
	    yc = 6+gap*index
	    sigmoid_connect(13,tlc-80,yc,0,m,doc)
	    doc.setFont("courier",'normal');
	    doc.setFontSize(10);
	    doc.text(ax.decisions_table[0][m],tlc-60,yc-8,20)
	    doc.text(ax.decisions_table[3][m],tlc-60,yc+10,-20)
	}

	if(index%12 == 6 && mdecision_points.length >= 4) {
	    doc.setTextColor(0)
	    doc.setFont("helvetica",'bold');
	    /* (r,flen,xstart,yc) */
	    doc.setFontSize(12)
	    m = mdecision_points[mdecision_points.length-4]['label']
	    doc.text(m,tlc-130, yc-8)
	    yc = 6+gap*index
	    sigmoid_connect(26,tlc-120,yc,0,m,doc)
	    doc.setFont("courier",'normal');
	    doc.setFontSize(10);
	    doc.text(ax.decisions_table[0][m],tlc-103,yc-9,45)
	    doc.text(ax.decisions_table[6][m],tlc-103,yc+5,-45)
	}

	if(index%36 == 18 && mdecision_points.length >= 5) {
	    doc.setTextColor(0)
	    /* (r,flen,xstart,yc) */
	    doc.setFont("helvetica",'bold');
	    doc.setFontSize(12)
	    m = mdecision_points[mdecision_points.length-5]['label']
	    doc.text(m,tlc-170, yc-5)
	    yc = 10+gap*index ;
	    sigmoid_connect(101,20,150,1,m,doc)
	    doc.setFontSize(10);
	    doc.text(ax.decisions_table[0][m],40,yc-50,75)
	    doc.text(ax.decisions_table[12][m],40,yc+50,-75)
	}
	yc = 10+gap*index ;
	doc.setLineWidth(0.6);
	doc.setDrawColor(drawColor);
	doc.setFillColor(fillColor);
	circles.push([tlc,yc,2,"FD",drawColor,fillColor])
    }
    circles.forEach((x) => {
	doc.setDrawColor(x[4]);
	doc.setFillColor(x[5]);
	doc.circle(x[0],x[1],x[2],x[3])
    });
    doc.addPage("a4");
    var ynow = 10;
    var q = 0;
    doc.setFontSize(16);
    doc.setFont("helvetica",'bold');
    doc.setTextColor(0);
    doc.text("Full SSVC Tree "+coord+" definitions",10,10);
    var childlabels = ["",""]; 
    export_schema.decision_points.forEach(function(x,ix) {
	if(ynow > 230) {
	    doc.addPage("a4");
	    ynow = 20
	}
	doc.setFont("helvetica",'bold');
	doc.setTextColor(0,0,0);
	ynow = ynow + 10;
	doc.setFontSize(14);
	doc.text(x.label,20,ynow);
	if(x.label in isparent) {
	    /* Add a statement on cummulative score*/
	    doc.setFont("courier","normal");
	    doc.setFontSize(12);	    
	    var p = isparent[x.label];
	    var istring = "Note: This is a cummulative score of \"";
	    p.forEach((x,ik) => {
		if('label' in x) {
		    childlabels[ik] = x.label
		    var t = current_score.forEach(
			(b) => {
			    if(x.label in b) {
				istring += x.label + "\" and \"";
			    }
			},"");
		    }
	    })
	    /* Replace the string with cummulative information */
	    istring = istring.slice(0,-6) +".";
	    var f = istring.match(/.{1,65}(\s|$)/g);
	    for (var j = 0; j<f.length; j++) {
		doc.setFont("courier",'italic')
		ynow = ynow +5
		doc.text(f[j],20,ynow);
	    }	    
	    ynow = ynow + 5;
	    ynow = make_complex_table(x,doc,ynow,childlabels);
	}
	x.options.forEach(function(y) {
	    if(ynow > 230) {
		doc.addPage("a4");
		ynow = 20
	    }	    
	    ynow = ynow + 5
	    doc.setTextColor(0x17,0xa2,0xb8);
	    doc.setFont("courier","bolditalic");
	    doc.setFontSize(12);
	    if(y.label in lcolors) 
		doc.setTextColor(lcolors[y.label]);
	    var clabel = y.label[0].toUpperCase()+y.label.substr(1);
	    doc.text(clabel,20,ynow);
	    doc.setTextColor(0,0,0);
	    var tinfo = y.definition;
	    var f = tinfo.match(/.{1,45}(\s|$)/g);
	    doc.setFont("courier",'normal');
	    q = doc.getStringUnitWidth(clabel)
	    doc.text("=> "+f[0],20+q*5,ynow);
	    if(tinfo.length<= f[0].length) {
		ynow = ynow + 6
		return
	    }
	    f = tinfo.substr(f[0].length).match(/.{1,65}(\s|$)/g);
	    for (var j = 0; j<f.length; j++) {
		doc.setFont("courier",'normal')
		ynow = ynow +5
		doc.text(f[j],20,ynow);
	    }
	    ynow = ynow+6
	});
	ynow = ynow + 0

	if(ix == export_schema.decision_points.length-1)
	    doc.save(dfilename);
    });
    
}
function triggerDownload (dataURI,fname,el) {
    var evt = new MouseEvent('click', {
	view: window,
	bubbles: false,
	cancelable: true
    })
    var a = document.createElement('a');
    a.setAttribute('download', fname)
    a.setAttribute('href', dataURI)
    a.setAttribute('target', '_blank')
    a.dispatchEvent(evt);
    $(el).attr('href',dataURI)
    $(el).attr('download',fname)
    $(el).attr('onclick',null)
}
function make_png(nodownload,nextfun) {
    var linecolor = 'white'
    var fillcolor = 'black'
    $('.link').css({'fill-opacity': 0.01,stroke: fillcolor,'stroke-width':'6px'})
    $('circle').css({fill: '#B0C4DE',stroke: fillcolor,'stroke-width':'6px'})
    $('svg.mgraph').height('200px')
    $('#graph text').css({fill: "#6d426d","font-weight":"bold"});
    $('#graph textPath').css({fill: "black",
			      stroke:"#007bff",
			      "font-weight":"normal"});
    var svg = document.querySelector('svg.mgraph')
    var canvas = document.getElementById('canvas')
    $('svg.mgraph').css({background: '#f5f5f5'})
    var width = $('svg.mgraph').width()*2
    var height = $('svg.mgraph').height()*2
    canvas.width = width
    canvas.height = height
    var ctx = canvas.getContext('2d');
    var data = (new XMLSerializer()).serializeToString(svg);
    var DOMURL = window.URL || window.webkitURL || window;
    var img = new Image()
    var svgBlob = new Blob([data], {type: 'image/svg+xml;charset=utf-8'})
    var url = DOMURL.createObjectURL(svgBlob)
    var dfname = "exporter.png"
    img.onload = function () {
	ctx.clearRect ( 0, 0, width, height );
	ctx.drawImage(img, 0, 0,width,height);
	DOMURL.revokeObjectURL(url);
	var imgURI = canvas
	    .toDataURL('image/png')
	    .replace('image/png', 'image/octet-stream')
	if(nodownload)
	    $('#pngblob').val(imgURI.split(";")[1].replace("base64,",""))
	else
	    triggerDownload(imgURI,dfname,'#dlsvg')
	if(typeof(nextfun) == "function")
	    nextfun()
    }
    img.src = url
    return url
}

/* Render the decision tree graph as a PNG blob */
function tree_png() {
    const svg = document.querySelector('#graph svg.mgraph');
    if (!svg) return Promise.reject(new Error("no decision tree shown"));
    const clone = svg.cloneNode(true);
    /* Inline the computed styles: page stylesheets don't apply to the standalone image */
    const props = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "opacity",
                   "font-family", "font-size", "font-weight", "display", "visibility"];
    const copies = [clone, ...clone.querySelectorAll('*')];
    [svg, ...svg.querySelectorAll('*')].forEach((el, i) => {
        const style = getComputedStyle(el);
        props.forEach(p => copies[i].style.setProperty(p, style.getPropertyValue(p)));
    });
    /* Fit the image to the drawing, which can extend past the svg element and ignores zoom */
    const box = svg.getBBox(), margin = 20;
    const width = box.width + 2 * margin, height = box.height + 2 * margin;
    clone.setAttribute("viewBox", [box.x - margin, box.y - margin, width, height].join(" "));
    clone.setAttribute("width", width);
    clone.setAttribute("height", height);
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const scale = 2; /* sharper text when pasted */
            const canvas = document.createElement("canvas");
            canvas.width = width * scale;
            canvas.height = height * scale;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(resolve, "image/png");
        };
        img.onerror = () => reject(new Error("could not render the tree"));
        img.src = "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(new XMLSerializer().serializeToString(clone));
    });
}
function copy_tree_image() {
    /* Pass the promise itself, so Safari still treats the write as part of the click */
    navigator.clipboard.write([new ClipboardItem({ "image/png": tree_png() })])
        .then(() => topalert("Decision tree copied to the clipboard as an image", "success"))
        .catch(e => topalert("Could not copy the decision tree: " + e.message, "danger"));
}
function copym(containerid,ispurl) {
    var container = $(containerid)[0];
    if(!container)
	return 
    if (document.selection) {
	var range = document.body.createTextRange();
	range.moveToElementText(container);
	range.select().createTextRange();
	document.execCommand("copy");
    } else if (window.getSelection) {
	var range = document.createRange();
	range.selectNode(container);
	window.getSelection().addRange(range);
	document.execCommand("copy");
    }
    if(ispurl)
	topalert("SSVC permalink copied to clipboard","success")
    else
	topalert("SSVC vector copied to clipboard","success")
    if (window.getSelection)
	window.getSelection().removeAllRanges();
    else if (document.selection)
	document.selection.empty();
    else
	console.log("What kind of machine are you?");
    $('.permalink').addClass('d-none');    
}

function svgzoom(w) {
    const zf = w.value/w.max;
    const fh = parseInt($('svg.mgraph').attr("height"));
    const fw = parseInt($('svg.mgraph').attr("width"));
    const vbox = "0 0 "+String(parseInt(fw/zf)) + " " + String(parseInt(fh/zf))
    $('svg.mgraph').attr('viewBox',vbox);
}
