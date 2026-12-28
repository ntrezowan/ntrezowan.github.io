---
title: "SharePoint 2016 search topology"
date: 2017-06-18
draft: false
description: "If SharePoint search runs on one server, losing that server means nobody can find their documents. Here I spread search across four servers with PowerShell so that it survives a server failure, and show how to change the layout later."
---

| Hostname | Role        | Components                                                              |
|----------|-------------|-------------------------------------------------------------------------|
| App1     | Application | Admin, Crawl, Content Processing, Indexing, Query Processing, Analytics |
| App2     | Application | Admin, Crawl, Content Processing, Indexing, Query Processing, Analytics |
| Web1     | Web Front   | Indexing, Query Processing                                              |
| Web2     | Web Front   | Indexing, Query Processing                                              |

### A. Configuring a new Search Topology

1. Create a new Search application `Search Service Application` with database name `SharePoint_Search`; 
```
$ssa = New-SPEnterpriseSearchServiceApplication -Name "Search Service Application" -DatabaseName "SharePoint_Search" -ApplicationPool "Search Service AppPool" -AdminApplicationPool "Search Service AdminAppPool"
```

2. Create a new proxy for Search application `Search Service Application Proxy`; 
```
New-SPEnterpriseSearchServiceApplicationProxy -Name "Search Service Application Proxy" -SearchApplication $ssa
```

3. Save the Search Service Application into a variable;
```
$ssa = Get-SPEnterpriseSearchServiceApplication
```

4. Define variables (hostA, hostB...) for each servers that will be included in the Search topology;
```
$hostA = Get-SPEnterpriseSearchServiceInstance | ?{$_.Server -match "App1"}
$hostB = Get-SPEnterpriseSearchServiceInstance | ?{$_.Server -match "App2"}
$hostC = Get-SPEnterpriseSearchServiceInstance | ?{$_.Server -match "Web1"}
$hostD = Get-SPEnterpriseSearchServiceInstance | ?{$_.Server -match "Web2"}
```

5. Start Search Service in all the servers that will be included in the Search topology;
```
Start-SPEnterpriseSearchServiceInstance -Identity $hostA
Start-SPEnterpriseSearchServiceInstance -Identity $hostB
Start-SPEnterpriseSearchServiceInstance -Identity $hostC
Start-SPEnterpriseSearchServiceInstance -Identity $hostD
```

6. Verify that Search instance is running in all the servers. Repeat until the status of each one is `Online`;
```
Get-SPEnterpriseSearchServiceInstance -Identity $hostA
Get-SPEnterpriseSearchServiceInstance -Identity $hostB
Get-SPEnterpriseSearchServiceInstance -Identity $hostC
Get-SPEnterpriseSearchServiceInstance -Identity $hostD
```

7. Clone current active topology;
```
$active = Get-SPEnterpriseSearchTopology -SearchApplication $ssa -Active
$clone = New-SPEnterpriseSearchTopology -SearchApplication $ssa -Clone -SearchTopology $active
```
On a new Search Service Application, run `Get-SPEnterpriseSearchComponent -SearchTopology $clone` and check that the clone is empty. If it already has components, remove them or skip the matching commands below, otherwise a server will get duplicate components.

8. Configure `App1` and `App2` to have Admin, Crawl, Content Processing, Indexing, Query Processing and Analytics;
```
New-SPEnterpriseSearchAdminComponent -SearchTopology $clone -SearchServiceInstance $hostA
New-SPEnterpriseSearchCrawlComponent -SearchTopology $clone -SearchServiceInstance $hostA
New-SPEnterpriseSearchContentProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostA
New-SPEnterpriseSearchAnalyticsProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostA
New-SPEnterpriseSearchQueryProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostA
New-SPEnterpriseSearchIndexComponent -SearchTopology $clone -SearchServiceInstance $hostA -IndexPartition 0
```
```
New-SPEnterpriseSearchAdminComponent -SearchTopology $clone -SearchServiceInstance $hostB
New-SPEnterpriseSearchCrawlComponent -SearchTopology $clone -SearchServiceInstance $hostB
New-SPEnterpriseSearchContentProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostB
New-SPEnterpriseSearchAnalyticsProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostB
New-SPEnterpriseSearchQueryProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostB
New-SPEnterpriseSearchIndexComponent -SearchTopology $clone -SearchServiceInstance $hostB -IndexPartition 0
```

9. Configure `Web1` and `Web2` to have Query Processing and Indexing;
```
New-SPEnterpriseSearchQueryProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostC
New-SPEnterpriseSearchIndexComponent -SearchTopology $clone -SearchServiceInstance $hostC -IndexPartition 0
```
```
New-SPEnterpriseSearchQueryProcessingComponent -SearchTopology $clone -SearchServiceInstance $hostD
New-SPEnterpriseSearchIndexComponent -SearchTopology $clone -SearchServiceInstance $hostD -IndexPartition 0
```

10. Activate clone topology;
```
$clone.Activate()
```

11. Go to `CA > General Application Settings > Farm Search Administration > Search Service Application`. All the servers will be listed under Search Application Topology.

12. Verify the topology;
```
Get-SPEnterpriseSearchTopology -SearchApplication $ssa
```  
This will print all the topologies including the inactive one.

13. Check the status of the index components;
```
Get-SPEnterpriseSearchStatus -SearchApplication $ssa -Text
```

14.	To remove inactive topologies, run the following command;
```
Get-SPEnterpriseSearchServiceApplication | Get-SPEnterpriseSearchTopology |? {$_.State -eq "Inactive"} |% { Remove-SPEnterpriseSearchTopology -Identity $_ -Confirm:$false}
```

___

### B. Modifying an existing Search Topology

The following removes the index component from a server. The index partition must have at least one other replica that is `Active`, because the last replica of a partition cannot be removed this way. To move an index to another server, add the new index component first, activate the topology, wait until `Get-SPEnterpriseSearchStatus -SearchApplication $ssa -Text` shows the new component as `Active`, and only then do these steps.

1. Save active search topology into a variable;
```
$ssa = Get-SPEnterpriseSearchServiceApplication
$active = Get-SPEnterpriseSearchTopology -SearchApplication $ssa -Active
```

2. Clone the active topology;
```
$clone = New-SPEnterpriseSearchTopology -SearchApplication $ssa -Clone -SearchTopology $active
```

3. To remove the old index component from the clone topology, we need to find its `ComponentId`. Run the following command to find `ComponentId` of the server under the clone topology;
```
Get-SPEnterpriseSearchComponent -SearchTopology $clone
```  
For example, App2 will have an index with ComponentId, `c8309775-dcf3-4a07-8598-05dbc98b04b0`.

4. Run the following command to remove the index from the server;
```
Remove-SPEnterpriseSearchComponent -Identity 'c8309775-dcf3-4a07-8598-05dbc98b04b0' -SearchTopology $clone
```

5. Activate the new cloned topology;
```
$clone.Activate()
```

6. To remove inactive topologies, run the following command;
```
Get-SPEnterpriseSearchServiceApplication | Get-SPEnterpriseSearchTopology |? {$_.State -eq "Inactive"} |% { Remove-SPEnterpriseSearchTopology -Identity $_ -Confirm:$false}
```

___

**Changing Index path**

Default index location is at `C:\Program Files\Microsoft Office Servers\16.0\Data\Office Server\Applications` which may create issue since it's reading/writing to a slow I/O hard disk. To change the location and move it to a flash drive, create the index component with `-RootDirectory`. Here `$hostA` is the search service instance of the server that will hold the index, and the folder must already exist on that server;
```
New-SPEnterpriseSearchIndexComponent -SearchTopology $clone -SearchServiceInstance $hostA -IndexPartition 0 -RootDirectory Z:\FlashDrive\Index\0
```
We need to run this command before activating the topology.

